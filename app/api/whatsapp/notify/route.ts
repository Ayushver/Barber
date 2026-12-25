import { timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';

type NotifyBody = {
  phone?: string;
  kind?: 'booking_confirmation' | 'near_turn';
  tokenNumber?: string | number;
  waitMinutes?: number;
  optIn?: boolean;
};

function authorized(request: Request) {
  const expected = process.env.WHATSAPP_ADMIN_SECRET;
  const supplied = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (!expected || !supplied) return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(supplied);
  return a.length === b.length && timingSafeEqual(a, b);
}

function normalizeIndianPhone(value: string) {
  const digits = value.replace(/\D/g, '');
  if (/^[6-9]\d{9}$/.test(digits)) return `91${digits}`;
  if (/^91[6-9]\d{9}$/.test(digits)) return digits;
  return null;
}

export async function POST(request: Request) {
  if (!authorized(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN;
  const graphVersion = process.env.WHATSAPP_GRAPH_API_VERSION;
  const language = process.env.WHATSAPP_TEMPLATE_LANGUAGE || 'hi';
  if (!phoneId || !accessToken || !graphVersion) {
    return NextResponse.json(
      { error: 'WhatsApp is not configured. Set PHONE_NUMBER_ID, ACCESS_TOKEN and GRAPH_API_VERSION.' },
      { status: 503 },
    );
  }

  let body: NotifyBody;
  try {
    body = (await request.json()) as NotifyBody;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }

  if (body.optIn !== true) {
    return NextResponse.json({ error: 'Customer WhatsApp opt-in is required.' }, { status: 400 });
  }
  if (body.kind !== 'booking_confirmation' && body.kind !== 'near_turn') {
    return NextResponse.json({ error: 'Unsupported notification type.' }, { status: 400 });
  }

  const to = typeof body.phone === 'string' ? normalizeIndianPhone(body.phone) : null;
  if (!to) return NextResponse.json({ error: 'Enter a valid Indian mobile number.' }, { status: 400 });

  const tokenNumber = String(body.tokenNumber ?? '').trim();
  if (!tokenNumber || tokenNumber.length > 12) {
    return NextResponse.json({ error: 'A valid token number is required.' }, { status: 400 });
  }
  const waitMinutes = Number(body.waitMinutes);
  if (!Number.isInteger(waitMinutes) || waitMinutes < 0 || waitMinutes > 1440) {
    return NextResponse.json({ error: 'Wait time must be between 0 and 1440 minutes.' }, { status: 400 });
  }

  const templateName = body.kind === 'booking_confirmation'
    ? process.env.WHATSAPP_BOOKING_TEMPLATE
    : process.env.WHATSAPP_NEAR_TURN_TEMPLATE;
  if (!templateName) {
    return NextResponse.json({ error: 'The required WhatsApp template name is not configured.' }, { status: 503 });
  }

  const response = await fetch(
    `https://graph.facebook.com/${graphVersion}/${phoneId}/messages`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to,
        type: 'template',
        template: {
          name: templateName,
          language: { code: language },
          components: [{
            type: 'body',
            parameters: [
              { type: 'text', text: tokenNumber },
              { type: 'text', text: String(waitMinutes) },
            ],
          }],
        },
      }),
      cache: 'no-store',
    },
  );

  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    // Do not log or return access tokens or full customer phone numbers.
    return NextResponse.json(
      { error: 'Meta WhatsApp API rejected the message.', details: result?.error?.message || 'Unknown API error.' },
      { status: response.status >= 500 ? 502 : 400 },
    );
  }

  return NextResponse.json({
    success: true,
    messageId: result?.messages?.[0]?.id ?? null,
    status: 'accepted_by_meta',
  });
}
