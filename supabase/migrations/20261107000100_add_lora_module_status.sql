-- LoRa module presence and heartbeat status for the mobile dashboard.
-- The app shows "Active" only when is_active is true and the most recent
-- heartbeat is less than five minutes old.

create table public.lora_module_status (
  id smallint primary key default 1 check (id = 1),
  is_active boolean not null default false,
  last_heartbeat timestamptz,
  updated_at timestamptz not null default now()
);

insert into public.lora_module_status (id, is_active)
values (1, false)
on conflict (id) do nothing;

alter table public.lora_module_status enable row level security;

create policy "App can read LoRa module status"
  on public.lora_module_status
  for select
  to anon, authenticated
  using (true);

alter publication supabase_realtime add table public.lora_module_status;

-- Run this from the Pi or its trusted server every 1-2 minutes while the
-- LoRa receiver is operating. It makes the app display "Active".
--
-- insert into public.lora_module_status (
--   id,
--   is_active,
--   last_heartbeat,
--   updated_at
-- )
-- values (1, true, now(), now())
-- on conflict (id) do update
-- set is_active = true,
--     last_heartbeat = excluded.last_heartbeat,
--     updated_at = excluded.updated_at;
--
-- To explicitly mark the module inactive:
-- update public.lora_module_status
-- set is_active = false, updated_at = now()
-- where id = 1;
