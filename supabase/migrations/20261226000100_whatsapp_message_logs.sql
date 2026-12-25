create table if not exists public.whatsapp_message_logs (
  id bigint generated always as identity primary key,
  token_id uuid not null references public.tokens(id) on delete cascade,
  event text not null check (event in ('booking_confirmation','turn_notification')),
  status text not null default 'pending' check (status in ('pending','sent','failed')),
  provider_message_id text,
  error_message text,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  unique (token_id, event)
);

alter table public.whatsapp_message_logs enable row level security;
revoke all on public.whatsapp_message_logs from anon, authenticated;
grant all on public.whatsapp_message_logs to service_role;
