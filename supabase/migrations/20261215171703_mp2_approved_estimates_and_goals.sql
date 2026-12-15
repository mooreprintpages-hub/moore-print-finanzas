-- A private quote snapshot is never a payment or a public price.
create table public.mp2_estimates (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.mp2_businesses,
  request_key uuid not null,
  offer_id bigint not null,
  description text not null check(length(btrim(description)) between 1 and 500),
  quantity integer not null check(quantity between 1 and 10000),
  cost_cents bigint not null check(cost_cents between 1 and 100000000000),
  sale_cents bigint not null check(sale_cents between 1 and 100000000000),
  choice text not null check(choice in ('minimum','low','recommended','high','manual')),
  rule_version smallint not null default 1,
  breakdown jsonb not null check(jsonb_typeof(breakdown)='object' and octet_length(breakdown::text)<=2048),
  created_by uuid not null default auth.uid() references auth.users,
  created_at timestamptz not null default now(),
  unique(business_id,request_key),unique(business_id,id)
);
alter table public.mp2_offers add unique (business_id,id);
alter table public.mp2_estimates add foreign key (business_id,offer_id) references public.mp2_offers(business_id,id);
create index mp2_estimate_offer on public.mp2_estimates(business_id,offer_id);
create index mp2_estimate_time on public.mp2_estimates(business_id,created_at desc,id desc);
create table public.mp2_estimate_orders (
  order_id uuid primary key references public.mp2_orders(request_id),
  business_id uuid not null references public.mp2_businesses,
  estimate_id uuid not null,
  created_by uuid not null default auth.uid() references auth.users,
  created_at timestamptz not null default now(),
  foreign key(business_id,estimate_id) references public.mp2_estimates(business_id,id),
  unique(business_id,estimate_id)
);
create table public.mp2_targets (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.mp2_businesses,
  request_key uuid not null,
  starts date not null,
  until_date date not null check(until_date>starts and until_date-starts<=366),
  sales_cents bigint not null check(sales_cents between 0 and 100000000000),
  savings_cents bigint not null check(savings_cents between 0 and 100000000000),
  reserved_cents bigint not null check(reserved_cents between 0 and 100000000000),
  created_by uuid not null default auth.uid() references auth.users,
  created_at timestamptz not null default now(),
  unique(business_id,request_key)
);
create index mp2_targets_period on public.mp2_targets(business_id,starts,until_date,created_at desc,id desc);
do $$
declare t text;
begin
  foreach t in array array['mp2_estimates','mp2_estimate_orders','mp2_targets'] loop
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
grant insert(business_id,request_key,offer_id,description,quantity,cost_cents,sale_cents,choice,breakdown)
  on public.mp2_estimates to authenticated;
grant insert(business_id,order_id,estimate_id) on public.mp2_estimate_orders to authenticated;
grant insert(business_id,request_key,starts,until_date,sales_cents,savings_cents,reserved_cents)
  on public.mp2_targets to authenticated;

create function public.mp2_check_selection() returns trigger language plpgsql security invoker set search_path='' as $$
begin
  if not exists (
    select from public.mp2_orders o join public.mp2_estimates e on e.business_id=o.business_id
    join public.mp2_requests r on r.id=o.request_id
    where o.business_id=new.business_id and o.request_id=new.order_id and e.id=new.estimate_id
      and r.product_id='libre' and o.total_cents=e.sale_cents and r.quantity=e.quantity
      and o.created_by=(select auth.uid())
  ) then raise exception 'La propuesta no corresponde al pedido';end if;
  return new;
end $$;
revoke all on function public.mp2_check_selection() from public,anon,authenticated;
create trigger mp2_check_selection before insert on public.mp2_estimate_orders
  for each row execute function public.mp2_check_selection();

create function public.mp2_order_from_estimate(
  p_business uuid,p_key uuid,p_estimate uuid,p_product text,p_variant text,p_width integer,p_height integer,
  p_quantity integer,p_notes text,p_expected_tariff uuid,p_total bigint,p_client uuid,p_client_name text,
  p_phone text,p_due date,p_advance bigint,p_method text,p_physical_note text default null
) returns table(order_id uuid,folio text) language plpgsql security invoker set search_path='' as $$
declare result record; previous uuid;
begin
  if not exists(select from public.mp2_estimates e where e.business_id=p_business and e.id=p_estimate
    and e.quantity=p_quantity and e.sale_cents=p_total)
  then raise exception 'Revisa el precio autorizado'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('estimate.'||p_estimate::text,0));
  if p_physical_note is null then
    select * into strict result from public.mp2_new_internal_order(p_business,p_key,p_product,p_variant,
      p_width,p_height,p_quantity,p_notes,p_expected_tariff,p_total,p_client,p_client_name,p_phone,p_due,p_advance,p_method);
  else
    select * into strict result from public.mp2_new_internal_order_with_note(p_business,p_key,p_product,p_variant,
      p_width,p_height,p_quantity,p_notes,p_expected_tariff,p_total,p_client,p_client_name,p_phone,p_due,p_advance,p_method,p_physical_note);
  end if;
  select x.order_id into previous from public.mp2_estimate_orders x
    where x.business_id=p_business and x.estimate_id=p_estimate;
  if previous is null then
    insert into public.mp2_estimate_orders(business_id,order_id,estimate_id)
      values(p_business,result.order_id,p_estimate);
  elsif previous<>result.order_id then raise exception 'Propuesta ya convertida';
  end if;
  return query select result.order_id::uuid,result.folio::text;
end $$;
revoke execute on function public.mp2_order_from_estimate from public,anon,authenticated;
grant execute on function public.mp2_order_from_estimate to authenticated;

create view public.mp2_estimate_history with(security_invoker=true) as
select e.id,e.business_id,e.created_at,e.quantity,e.cost_cents,e.sale_cents,e.choice,e.description,
  e.breakdown, f.product,s.name as supplier_name,x.order_id,r.folio
from public.mp2_estimates e join public.mp2_offers f on f.business_id=e.business_id and f.id=e.offer_id
join public.mp2_suppliers s on s.id=f.supplier_id and s.business_id=f.business_id
left join public.mp2_estimate_orders x on x.business_id=e.business_id and x.estimate_id=e.id
left join public.mp2_requests r on r.id=x.order_id;
revoke all on public.mp2_estimate_history from public,anon,authenticated;
grant select on public.mp2_estimate_history to authenticated;
create view public.mp2_cost_review with(security_invoker=true) as
select m.business_id,m.request_id,m.folio,coalesce(h.product,m.product_id) product_id,m.total_cents,
  m.material_cost_cents,m.direct_expense_cents,m.contribution_cents,h.cost_cents estimated_cents,h.supplier_name
from public.mp2_order_margin m left join public.mp2_estimate_history h
  on h.business_id=m.business_id and h.order_id=m.request_id;
revoke all on public.mp2_cost_review from public,anon,authenticated;
grant select on public.mp2_cost_review to authenticated;

-- Only closed transactions supply costs. Quote history supplies the label and the target baseline.
create or replace function public.mp2_period(p_business uuid,p_from date,p_until date) returns jsonb
language sql stable security invoker set search_path='' as $$
with bounds as (
  select p_from::timestamp at time zone 'America/Mexico_City' a,
         p_until::timestamp at time zone 'America/Mexico_City' b
), delivered as (
  select distinct order_id from public.mp2_order_events, bounds
  where business_id=p_business and created_at>=a and created_at<b
    and after_state->>'stage'='delivered' and before_state->>'stage' is distinct from 'delivered'
), items as (
  select coalesce(f.product,r.product_id) as product_id, o.total_cents,
    coalesce((select sum(cost_cents) from public.mp2_material_usage u
      where u.order_id=o.request_id and u.business_id=p_business),0)
    + coalesce((select sum(amount_cents) from public.mp2_expenses e
      where e.order_id=o.request_id and e.business_id=p_business),0) direct
  from delivered d join public.mp2_orders o on o.request_id=d.order_id
    join public.mp2_requests r on r.id=o.request_id
    left join public.mp2_estimate_orders x on x.order_id=o.request_id and x.business_id=o.business_id
    left join public.mp2_estimates e on e.id=x.estimate_id and e.business_id=x.business_id
    left join public.mp2_offers f on f.id=e.offer_id and f.business_id=e.business_id
  where o.business_id=p_business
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
  'target',(select jsonb_build_object('sales',sales_cents,'savings',savings_cents,'reserved',reserved_cents)
    from public.mp2_targets where business_id=p_business and starts=p_from and until_date=p_until
    order by created_at desc,id desc limit 1),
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
create function public.mp2_demand(p_business uuid,p_year integer)
returns table(month_no integer, jobs bigint, prior_jobs bigint, amount numeric)
language sql stable security invoker set search_path='' as $$
with activations as (
  select (created_at at time zone 'America/Mexico_City')::date as day,total_cents
  from public.mp2_orders
  where business_id=p_business
    and created_at>=make_date(p_year-1,1,1)::timestamp at time zone 'America/Mexico_City'
    and created_at<make_date(p_year+1,1,1)::timestamp at time zone 'America/Mexico_City'
)
select extract(month from day)::integer,
  count(*) filter(where extract(year from day)=p_year),
  count(*) filter(where extract(year from day)=p_year-1),
  coalesce(sum(total_cents) filter(where extract(year from day)=p_year),0)
from activations where exists(select from public.mp2_memberships m where m.business_id=p_business
  and m.user_id=(select auth.uid()) and m.role='owner')
group by 1 order by 1;
$$;
revoke execute on function public.mp2_demand from public,anon,authenticated;
grant execute on function public.mp2_demand to authenticated;
