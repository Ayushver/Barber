# Smart Barber Shop (core version)
1. Create a Supabase project. Run supabase/schema.sql once in the SQL editor.
2. Authentication > Users: add the barber. Turn off new sign-ups. Then run:
   `insert into admins select id from auth.users where email='you@example.com';`
3. Copy .env.example to .env.local and fill it. `npm install && npm run dev`
4. Vercel: import the repo, add the three variables, deploy. Set NEXT_PUBLIC_SITE_URL to the final address and redeploy.
5. Log in at /admin and download the QR. Do not change the domain after printing.

Shop name, address, hours and services: edit the `shop` and `services` tables in Supabase.

Not built yet: WhatsApp, A4 poster, settings screen, logo, prices, holidays, multiple barbers, token prefix.
Updates use 4-second refresh, not Supabase Realtime. Styling is plain CSS, not Tailwind.
