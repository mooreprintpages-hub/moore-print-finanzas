-- Additive test upgrade. All amounts in MXN cents. Existing orders and tariffs stay unchanged.
alter table public.mp2_suppliers
  add column contact text check (length(contact)<=160),
  add column location text check (length(location)<=200);
grant insert(contact,location) on public.mp2_suppliers to authenticated;

-- Each row is a complete, immutable supplier price revision.
create table public.mp2_offers (
  id bigint generated always as identity primary key,
  business_id uuid not null references public.mp2_businesses,
  supplier_id uuid not null,
  request_key uuid not null,
  product text not null check (product=btrim(product) and length(product) between 1 and 100),
  basis text not null check (basis in ('piece','pack','area','length','sheet','litre')),
  rate_cents bigint not null check (rate_cents between 1 and 100000000000),
  minimum_milli integer not null default 0 check (minimum_milli>=0),
  pack_size integer not null default 1 check (pack_size between 1 and 1000000),
  sheet_width integer, sheet_height integer,
  freight_cents bigint not null check (freight_cents between 0 and 100000000000),
  transit_cents bigint not null check (transit_cents between 0 and 100000000000),
  lead_days integer not null check (lead_days between 0 and 3650),
  quality smallint check (quality between 1 and 5),
  reliability smallint check (reliability between 0 and 100),
  waste smallint not null check (waste between 0 and 99),
  available boolean not null,
  break_milli integer check (break_milli>0),
  discount smallint not null default 0 check (discount between 0 and 99),
  notes text check (length(notes)<=400),
  created_by uuid not null default auth.uid() references auth.users,
  created_at timestamptz not null default now(),
  foreign key (business_id,supplier_id) references public.mp2_suppliers(business_id,id),
  unique (business_id,request_key),
  check ((discount>0)=(break_milli is not null)),
  check (basis<>'sheet' or (sheet_width is not null and sheet_width between 1 and 100000
                          and sheet_height is not null and sheet_height between 1 and 100000))
);
create index mp2_offers_lookup on public.mp2_offers(business_id,product,supplier_id,basis,id desc);
create index mp2_offers_vendor on public.mp2_offers(business_id,supplier_id,id desc);
create view public.mp2_current_offers with(security_invoker=true) as
select f.*, s.name supplier_name, s.contact, s.location from (
  select o.*, row_number() over w as revision_rank, lead(rate_cents) over w as previous_cents,
         lead(pack_size) over w as previous_pack, lead(sheet_width) over w as previous_width,
         lead(sheet_height) over w as previous_height
  from public.mp2_offers o window w as (partition by business_id,product,supplier_id,basis order by id desc)
) f join public.mp2_suppliers s on s.business_id=f.business_id and s.id=f.supplier_id
where revision_rank=1;
revoke all on public.mp2_current_offers from public,anon,authenticated;
grant select on public.mp2_current_offers to authenticated;

-- A payable is a commitment only. Settlement is one real expense, never an extra payment row.
create table public.mp2_payables (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.mp2_businesses,
  request_key uuid not null,
  supplier_id uuid,
  description text not null check (length(btrim(description)) between 1 and 200),
  amount_cents bigint not null check (amount_cents between 1 and 100000000000),
  due_date date not null,
  created_by uuid not null default auth.uid() references auth.users,
  created_at timestamptz not null default now(),
  unique (business_id,id), unique(business_id,request_key),
  foreign key (business_id,supplier_id) references public.mp2_suppliers(business_id,id)
);
create index mp2_payables_due on public.mp2_payables(business_id,due_date,id);
create index mp2_payables_vendor on public.mp2_payables(business_id,supplier_id);
alter table public.mp2_expenses
  drop constraint mp2_expenses_category_check,
  add constraint mp2_expenses_category_check check (category in
    ('rent','services','transport','fuel','fare','outsourcing','supplies','labor','other','personal','equipment')),
  add column payable_id uuid,
  add column fixed boolean not null default false,
  add unique (business_id,payable_id),
  add foreign key (business_id,payable_id) references public.mp2_payables(business_id,id),
  add check (order_id is null or (category not in ('personal','equipment') and not fixed));
grant insert(payable_id,fixed) on public.mp2_expenses to authenticated;
create or replace function public.mp2_guard_expense() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  if new.order_id is not null and not exists(
    select 1 from public.mp2_orders where request_id=new.order_id and business_id=new.business_id
  ) then raise exception 'Pedido no disponible'; end if;
  if new.payable_id is not null and not exists(
    select 1 from public.mp2_payables where id=new.payable_id and business_id=new.business_id
      and amount_cents=new.amount_cents and new.category not in ('personal','equipment')
  ) then raise exception 'Verifica el importe y el compromiso de pago'; end if;
  return new;
end $$;
create view public.mp2_pending_dues with(security_invoker=true) as
select d.*,s.name supplier_name from public.mp2_payables d
left join public.mp2_suppliers s on s.id=d.supplier_id and s.business_id=d.business_id
where not exists(select from public.mp2_expenses e where e.business_id=d.business_id and e.payable_id=d.id);
revoke all on public.mp2_pending_dues from public,anon,authenticated;
grant select on public.mp2_pending_dues to authenticated;

create table public.mp2_counts (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.mp2_businesses,
  request_key uuid not null,
  opening_cents bigint not null check (opening_cents between 0 and 100000000000),
  counted_cents bigint not null check (counted_cents between 0 and 100000000000),
  expected_cents bigint not null,
  created_by uuid not null default auth.uid() references auth.users,
  created_at timestamptz not null default now(),
  unique(business_id,request_key)
);
create index mp2_counts_by_day on public.mp2_counts(business_id,created_at desc,id);
create table public.mp2_service_log (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.mp2_businesses,
  request_key uuid not null,
  machine text not null check (length(btrim(machine)) between 1 and 100),
  description text not null check (length(btrim(description)) between 1 and 200),
  next_date date not null,
  created_by uuid not null default auth.uid() references auth.users,
  created_at timestamptz not null default now(),
  unique(business_id,request_key)
);
create index mp2_service_due on public.mp2_service_log(business_id,machine,created_at desc,id);
alter table public.mp2_materials add column reorder_at integer check (reorder_at>=0);
grant insert(reorder_at),update(reorder_at) on public.mp2_materials to authenticated;
create policy owner_threshold on public.mp2_materials for update to authenticated
  using (exists (select from public.mp2_memberships m where m.business_id=mp2_materials.business_id
    and m.user_id=(select auth.uid()) and m.role='owner'))
  with check (exists (select from public.mp2_memberships m where m.business_id=mp2_materials.business_id
    and m.user_id=(select auth.uid()) and m.role='owner'));

do $$
declare t text;
begin
  foreach t in array array['mp2_offers','mp2_payables','mp2_counts','mp2_service_log'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from public,anon,authenticated',t);
    execute format('grant select on public.%I to authenticated',t);
    execute format('create policy owner_read on public.%I for select to authenticated using (
      exists (select from public.mp2_memberships m where m.business_id=%I.business_id
      and m.user_id=(select auth.uid()) and m.role=''owner''))',t,t);
    execute format('create policy owner_insert on public.%I for insert to authenticated with check (
      created_by=(select auth.uid()) and exists (select from public.mp2_memberships m
      where m.business_id=%I.business_id and m.user_id=(select auth.uid()) and m.role=''owner''))',t,t);
    execute format('create index %I on public.%I(created_by)',t||'_author',t);
  end loop;
end $$;
grant insert(business_id,request_key,supplier_id,product,basis,rate_cents,minimum_milli,pack_size,
  sheet_width,sheet_height,freight_cents,transit_cents,lead_days,quality,reliability,waste,available,
  break_milli,discount,notes) on public.mp2_offers to authenticated;
grant insert(business_id,request_key,supplier_id,description,amount_cents,due_date) on public.mp2_payables to authenticated;
grant insert(business_id,request_key,opening_cents,counted_cents) on public.mp2_counts to authenticated;
grant insert(business_id,request_key,machine,description,next_date) on public.mp2_service_log to authenticated;

create index mp2_payment_time on public.mp2_payments(created_at,order_id);
create index mp2_purchase_time on public.mp2_purchases(business_id,created_at);
create index mp2_usage_waste_time on public.mp2_material_usage(business_id,created_at) where kind='waste';
create index mp2_orders_created_time on public.mp2_orders(business_id,created_at);
create index mp2_order_events_delivered on public.mp2_order_events(business_id,created_at,order_id)
  where after_state->>'stage'='delivered' and before_state->>'stage' is distinct from 'delivered';

-- Cash from midnight in Toluca through the current transaction snapshot.
create function public.mp2_set_count() returns trigger language plpgsql security invoker set search_path='' as $$
declare start_at timestamptz := date_trunc('day', now(), 'America/Mexico_City');
begin
  new.expected_cents:=new.opening_cents
    + (select coalesce(sum(p.amount_cents),0) from public.mp2_payments p join public.mp2_orders o
       on o.request_id=p.order_id where o.business_id=new.business_id and p.method='cash' and p.created_at>=start_at)
    - (select coalesce(sum(cost_cents),0) from public.mp2_purchases
       where business_id=new.business_id and method='cash' and created_at>=start_at)
    - (select coalesce(sum(amount_cents),0) from public.mp2_expenses
       where business_id=new.business_id and method='cash' and created_at>=start_at);
  return new;
end $$;
revoke execute on function public.mp2_set_count() from public,anon,authenticated;
create trigger mp2_set_count before insert on public.mp2_counts for each row execute function public.mp2_set_count();

create view public.mp2_stock with(security_invoker=true) as
select m.business_id,m.id,m.name,m.unit,m.reorder_at,coalesce(p.stock,0)-coalesce(u.used,0) as remaining
from public.mp2_materials m
left join (select business_id,material_id,sum(quantity) stock from public.mp2_purchases group by 1,2) p
  on p.business_id=m.business_id and p.material_id=m.id
left join (select p.business_id,p.material_id,sum(u.quantity) used from public.mp2_purchases p
  join public.mp2_material_usage u on p.business_id=u.business_id and p.id=u.purchase_id group by 1,2) u
  on u.business_id=m.business_id and u.material_id=m.id;
revoke all on public.mp2_stock from public,anon,authenticated;
grant select on public.mp2_stock to authenticated;

-- Business reporting by actual delivery, not due date. Cost follows the work, cash follows the payment.
create function public.mp2_period(p_business uuid,p_from date,p_until date) returns jsonb
language sql stable security invoker set search_path='' as $$
with bounds as (
  select p_from::timestamp at time zone 'America/Mexico_City' a,
         p_until::timestamp at time zone 'America/Mexico_City' b
), delivered as (
  select distinct order_id from public.mp2_order_events, bounds
  where business_id=p_business and created_at>=a and created_at<b
    and after_state->>'stage'='delivered' and before_state->>'stage' is distinct from 'delivered'
), items as (
  select r.product_id, o.total_cents,
    coalesce((select sum(cost_cents) from public.mp2_material_usage u
      where u.order_id=o.request_id and u.business_id=p_business),0)
    + coalesce((select sum(amount_cents) from public.mp2_expenses e
      where e.order_id=o.request_id and e.business_id=p_business),0) direct
  from delivered d join public.mp2_orders o on o.request_id=d.order_id
    join public.mp2_requests r on r.id=o.request_id where o.business_id=p_business
), product as (
  select product_id, sum(total_cents) sales,sum(direct) costs,count(*) jobs,
    count(*) filter(where direct=0) missing from items group by 1
), expense as (
  select coalesce(sum(amount_cents) filter(where category='personal'),0) personal,
    coalesce(sum(amount_cents) filter(where category='equipment'),0) equipment,
    coalesce(sum(amount_cents) filter(where category not in ('personal','equipment') and order_id is null and fixed),0) fixed,
    coalesce(sum(amount_cents) filter(where category not in ('personal','equipment') and order_id is null and not fixed),0) variable,
    coalesce(sum(amount_cents) filter(where order_id is not null),0) direct_paid
  from public.mp2_expenses,bounds where business_id=p_business and created_at>=a and created_at<b
)
select jsonb_build_object(
  'orders', (select coalesce(sum(total_cents),0) from public.mp2_orders,bounds where business_id=p_business and created_at>=a and created_at<b),
  'received',(select coalesce(sum(p.amount_cents),0) from public.mp2_payments p join public.mp2_orders o on p.order_id=o.request_id,bounds
     where o.business_id=p_business and p.created_at>=a and p.created_at<b),
  'bought',(select coalesce(sum(cost_cents),0) from public.mp2_purchases,bounds where business_id=p_business and created_at>=a and created_at<b),
  'waste',(select coalesce(sum(cost_cents),0) from public.mp2_material_usage,bounds where business_id=p_business and kind='waste' and created_at>=a and created_at<b),
  'sales',(select coalesce(sum(sales),0) from product),
  'costs',(select coalesce(sum(costs),0) from product),
  'missing',(select coalesce(sum(missing),0) from product),
  'products',(select coalesce(jsonb_agg(to_jsonb(product) order by sales desc),'[]') from product)
) || to_jsonb(expense) from expense
where p_until>p_from and exists(select from public.mp2_memberships m where m.business_id=p_business
  and m.user_id=(select auth.uid()) and m.role='owner');
$$;
revoke all on function public.mp2_period(uuid,date,date) from public,anon,authenticated;
grant execute on function public.mp2_period(uuid,date,date) to authenticated;

create function public.mp2_brief(p_business uuid,p_today date) returns jsonb
language sql stable security invoker set search_path='' as $$
with stock as (
  select name,unit,remaining from public.mp2_stock where business_id=p_business and remaining<=reorder_at
), service as (
  select distinct on (machine) machine,next_date from public.mp2_service_log
  where business_id=p_business order by machine,created_at desc,id desc
), dues as (
  select * from public.mp2_pending_dues where business_id=p_business
), repeated as (
  select c.name,count(*) jobs from public.mp2_orders o join public.mp2_clients c on c.id=o.client_id
  where o.business_id=p_business and o.created_at >= (p_today-89)::timestamp at time zone 'America/Mexico_City'
  group by c.id having count(*)>=2 order by jobs desc,c.id limit 3
), batches as (
  select product_id,variant_id,count(*) jobs from public.mp2_order_summary
  where business_id=p_business and product_id<>'libre' and stage in ('approved','production') and blocked_reason is null
  group by 1,2 having count(*)>1 order by jobs desc,1,2 limit 3
)
select jsonb_build_object(
  'today', public.mp2_period(p_business,p_today,p_today+1),
  'payable',(select coalesce(sum(amount_cents),0) from dues),
  'due_soon',(select count(*) from dues where due_date<=p_today+7),
  'low',(select count(*) from stock),
  'materials',(select jsonb_agg(to_jsonb(x)) from (select * from stock order by name,unit limit 5)x),
  'service',(select jsonb_agg(to_jsonb(x)) from (select * from service where next_date<=p_today+7 order by next_date limit 5)x),
  'repeated',(select jsonb_agg(to_jsonb(repeated)) from repeated),
  'batches',(select jsonb_agg(to_jsonb(batches)) from batches),
  'increases',(select count(*) from public.mp2_current_offers where business_id=p_business
    and rate_cents>previous_cents and pack_size=previous_pack
    and sheet_width is not distinct from previous_width and sheet_height is not distinct from previous_height),
  'supplier',(select count(*) from public.mp2_orders where business_id=p_business and stage<>'delivered' and blocked_reason='supplier'),
  'material',(select count(*) from public.mp2_orders where business_id=p_business and stage<>'delivered' and blocked_reason='material')
) where exists(select from public.mp2_memberships m where m.business_id=p_business
    and m.user_id=(select auth.uid()) and m.role='owner');
$$;
revoke all on function public.mp2_brief(uuid,date) from public,anon,authenticated;
grant execute on function public.mp2_brief(uuid,date) to authenticated;

-- Keep the cash movement total intact, expose withdrawals and equipment separately.
create or replace view public.mp2_finance_flow with(security_invoker=true) as
select b.id as business_id, method.method,coalesce(p.amount,0)::bigint as received_cents,
  coalesce(c.amount,0)::bigint as purchases_cents,coalesce(e.business,0)::bigint as expenses_cents,
  (coalesce(p.amount,0)-coalesce(c.amount,0)-coalesce(e.amount,0))::bigint as net_flow_cents,
  coalesce(e.personal,0)::bigint as personal_cents, coalesce(e.equipment,0)::bigint as equipment_cents
from public.mp2_businesses b cross join (values('cash'),('transfer'),('card'),('other'))method(method)
left join lateral(select sum(p.amount_cents) amount from public.mp2_payments p join public.mp2_orders o
  on o.request_id=p.order_id where o.business_id=b.id and p.method=method.method)p on true
left join lateral(select sum(cost_cents) amount from public.mp2_purchases
  where business_id=b.id and mp2_purchases.method=method.method)c on true
left join lateral(select sum(amount_cents) amount,
  sum(amount_cents) filter(where category='personal') personal,
  sum(amount_cents) filter(where category='equipment') equipment,
  sum(amount_cents) filter(where category not in ('equipment','personal')) business
  from public.mp2_expenses where business_id=b.id and mp2_expenses.method=method.method)e on true
where exists(select from public.mp2_memberships m where m.business_id=b.id and m.user_id=(select auth.uid()) and m.role='owner');
