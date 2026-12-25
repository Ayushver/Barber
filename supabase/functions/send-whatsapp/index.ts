import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};

const json = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: cors });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const body = await req.json();
    const tokenId = String(body?.tokenId ?? "");
    const event = String(body?.event ?? "");
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(tokenId)) {
      return json({ error: "A valid tokenId is required." }, 400);
    }
    if (!["booking_confirmation", "turn_notification"].includes(event)) {
      return json({ error: "Unsupported WhatsApp event." }, 400);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const accessToken = Deno.env.get("WHATSAPP_ACCESS_TOKEN");
    const phoneNumberId = Deno.env.get("WHATSAPP_PHONE_NUMBER_ID");
    const graphVersion = Deno.env.get("WHATSAPP_GRAPH_API_VERSION");
    const language = Deno.env.get("WHATSAPP_TEMPLATE_LANGUAGE") ?? "en";
    const templateName = event === "booking_confirmation"
      ? Deno.env.get("WHATSAPP_BOOKING_TEMPLATE")
      : Deno.env.get("WHATSAPP_TURN_TEMPLATE");

    if (!supabaseUrl || !serviceKey) return json({ error: "Supabase server configuration is missing." }, 500);
    if (!accessToken || !phoneNumberId || !graphVersion || !templateName) {
      return json({ error: "WhatsApp API secrets or approved template settings are not configured yet." }, 503);
    }

    const db = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });
    const { data: token, error: tokenError } = await db
      .from("tokens")
      .select("id,no,name,phone,whatsapp_opt_in,status,day")
      .eq("id", tokenId)
      .maybeSingle();

    if (tokenError) return json({ error: "Could not verify booking." }, 500);
    if (!token) return json({ error: "Booking not found." }, 404);
    if (!token.whatsapp_opt_in) return json({ skipped: true, reason: "Customer did not opt in to WhatsApp." });
    if (event === "turn_notification" && !["called", "serving"].includes(token.status)) {
      return json({ skipped: true, reason: "Customer has not been called yet." });
    }
    if (event === "booking_confirmation" && token.status !== "waiting") {
      return json({ skipped: true, reason: "Booking is no longer waiting." });
    }

    const phone = String(token.phone ?? "").replace(/\\D/g, "");
    if (!/^[6-9][0-9]{9}$/.test(phone)) return json({ error: "Customer phone number is invalid." }, 400);

    const { data: statusData } = await db.rpc("public_status", { p_id: tokenId });
    const wait = Number(statusData?.token?.wait ?? 0);
    const destination = "91" + phone;
    const parameters = event === "booking_confirmation"
      ? [
          { type: "text", text: String(token.name).slice(0, 40) },
          { type: "text", text: String(token.no) },
          { type: "text", text: wait > 0 ? String(wait) : "0" },
        ]
      : [
          { type: "text", text: String(token.name).slice(0, 40) },
          { type: "text", text: String(token.no) },
        ];

    const { error: logError } = await db.from("whatsapp_message_logs").insert({
      token_id: tokenId,
      event,
      status: "pending",
    });
    if (logError?.code === "23505") return json({ already_processed: true });
    if (logError) return json({ error: "Could not record WhatsApp delivery attempt." }, 500);

    const graphResponse = await fetch(
      `https://graph.facebook.com/${graphVersion}/${phoneNumberId}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          recipient_type: "individual",
          to: destination,
          type: "template",
          template: {
            name: templateName,
            language: { code: language },
            components: [{ type: "body", parameters }],
          },
        }),
      },
    );

    const result = await graphResponse.json().catch(() => ({}));
    if (!graphResponse.ok) {
      const message = String(result?.error?.message ?? "WhatsApp provider rejected the message.").slice(0, 500);
      await db.from("whatsapp_message_logs")
        .update({ status: "failed", error_message: message })
        .eq("token_id", tokenId).eq("event", event);
      return json({ error: message }, 502);
    }

    const providerMessageId = result?.messages?.[0]?.id ?? null;
    await db.from("whatsapp_message_logs")
      .update({ status: "sent", provider_message_id: providerMessageId, sent_at: new Date().toISOString() })
      .eq("token_id", tokenId).eq("event", event);

    return json({ sent: true, messageId: providerMessageId });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Unexpected WhatsApp error." }, 500);
  }
});
