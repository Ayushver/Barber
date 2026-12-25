# WhatsApp Cloud API setup

This repository now includes a server-side WhatsApp Cloud API sender at `POST /api/whatsapp/notify`.
The access token is read only on the server; never add it to a `NEXT_PUBLIC_*` variable or commit it.

## Required Vercel environment variables

- `WHATSAPP_ADMIN_SECRET`: a long random secret used as a Bearer credential for this endpoint.
- `WHATSAPP_PHONE_NUMBER_ID`: the phone-number ID from Meta WhatsApp > API Setup.
- `WHATSAPP_ACCESS_TOKEN`: a server-side access token with WhatsApp messaging permission.
- `WHATSAPP_GRAPH_API_VERSION`: a currently supported Graph API version, for example the version shown in the Meta app's current API documentation.
- `WHATSAPP_BOOKING_TEMPLATE`: approved booking-confirmation template name.
- `WHATSAPP_NEAR_TURN_TEMPLATE`: approved near-turn template name.
- `WHATSAPP_TEMPLATE_LANGUAGE`: template language code; defaults to `hi`.

Create and get Meta approval for two WhatsApp message templates. Both templates must have exactly two body placeholders, in this order:
1. Token number
2. Estimated wait in minutes

Suggested Hindi copy:
- Booking: "आपकी बुकिंग कन्फर्म है। आपका टोकन {{1}} है। अनुमानित इंतज़ार {{2}} मिनट है। आपकी बारी नज़दीक आने पर हम WhatsApp पर संदेश भेजेंगे।"
- Near turn: "आपका टोकन {{1}} है। आपकी बारी लगभग {{2}} मिनट में आने वाली है। कृपया तैयार रहें।"

The customer must explicitly opt in to WhatsApp notifications before a message is sent.

## Test request

Send this only from a trusted server/admin environment. Do not put the admin secret in browser code or a public page.

```bash
curl -X POST "https://YOUR_DOMAIN/api/whatsapp/notify" \
  -H "Authorization: Bearer YOUR_WHATSAPP_ADMIN_SECRET" \
  -H "Content-Type: application/json" \
  -d '{
    "phone": "9876543210",
    "kind": "booking_confirmation",
    "tokenNumber": "001",
    "waitMinutes": 20,
    "optIn": true
  }'
```

A successful response means Meta accepted the request, not that the message was delivered.

## Important current limitation

The existing booking/admin queue still uses browser localStorage and the admin PIN is a demo PIN. It is not shared between devices and is not safe for real customer data. Do not connect the public booking form or expose the admin secret in the browser yet. Before enabling live notifications, connect the existing Supabase schema, add real Supabase admin authentication, persist the customer's opt-in, and call this server route from those trusted flows. The route is deliberately protected and does not send automatically from the current demo UI.
