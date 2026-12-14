begin;
create table public.mp_v2_settings (
  owner_id text primary key check (char_length(owner_id) between 1 and 200),
  rate_cents integer not null check (rate_cents between 100 and 10000000)
);
create table public.mp_v2_orders (
  owner_id text not null check (char_length(owner_id) between 1 and 200),
  folio text not null check (folio ~ '^MP-[A-F0-9]{10}$'),
  request_key uuid not null,
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  version integer not null default 1 check (version >= 1),
  created_at timestamptz not null default now(),
  primary key (owner_id, folio),
  unique (owner_id, request_key)
);
create index mp_v2_orders_owner_created_folio_idx on public.mp_v2_orders (owner_id, created_at desc, folio desc);
alter table public.mp_v2_settings enable row level security;
alter table public.mp_v2_orders enable row level security;
revoke all on table public.mp_v2_settings, public.mp_v2_orders from public, anon, authenticated, service_role;
grant select, insert on table public.mp_v2_settings to service_role;
grant update (owner_id, rate_cents) on table public.mp_v2_settings to service_role;
grant select on table public.mp_v2_orders to service_role;
grant insert (owner_id, folio, request_key, payload) on table public.mp_v2_orders to service_role;
grant update (payload, version) on table public.mp_v2_orders to service_role;
commit;
