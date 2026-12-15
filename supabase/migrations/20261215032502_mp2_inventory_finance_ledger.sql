create table public.mp2_suppliers (
 id uuid primary key default gen_random_uuid(), business_id uuid not null references public.mp2_businesses(id), name text not null check(char_length(trim(name)) between 1 and 100), created_by uuid not null default auth.uid() references auth.users(id), created_at timestamptz not null default now(), unique(business_id,id),unique(business_id,name)
);
create table public.mp2_materials (
 id uuid primary key default gen_random_uuid(), business_id uuid not null references public.mp2_businesses(id), name text not null check(char_length(trim(name)) between 1 and 100), unit text not null check(unit in ('piece','cm','cm2','g','ml')), created_by uuid not null default auth.uid() references auth.users(id), created_at timestamptz not null default now(), unique(business_id,id),unique(business_id,name,unit)
);
create table public.mp2_purchases (
 id uuid primary key default gen_random_uuid(), business_id uuid not null references public.mp2_businesses(id), supplier_id uuid not null, material_id uuid not null, request_key uuid not null, quantity integer not null check(quantity between 1 and 100000000), cost_cents bigint not null check(cost_cents between 1 and 100000000000), method text not null check(method in ('cash','transfer','card','other')), created_by uuid not null default auth.uid() references auth.users(id), created_at timestamptz not null default now(), unique(business_id,request_key),unique(business_id,id), foreign key(business_id,supplier_id) references public.mp2_suppliers(business_id,id),foreign key(business_id,material_id) references public.mp2_materials(business_id,id)
);
create table public.mp2_material_usage (
 id uuid primary key default gen_random_uuid(), business_id uuid not null references public.mp2_businesses(id), purchase_id uuid not null, order_id uuid references public.mp2_orders(request_id), request_key uuid not null, quantity integer not null check(quantity between 1 and 100000000), kind text not null check(kind in ('order','waste')), cost_cents bigint not null check(cost_cents>=0), created_by uuid not null default auth.uid() references auth.users(id), created_at timestamptz not null default now(), unique(business_id,request_key),foreign key(business_id,purchase_id) references public.mp2_purchases(business_id,id),check((kind='order' and order_id is not null) or (kind='waste' and order_id is null))
);
create table public.mp2_expenses (
 id uuid primary key default gen_random_uuid(), business_id uuid not null references public.mp2_businesses(id), order_id uuid references public.mp2_orders(request_id), request_key uuid not null, category text not null check(category in ('transport','rent','services','outsourcing','supplies','other')), description text not null check(char_length(trim(description)) between 1 and 200), amount_cents bigint not null check(amount_cents between 1 and 100000000000), method text not null check(method in ('cash','transfer','card','other')), created_by uuid not null default auth.uid() references auth.users(id), created_at timestamptz not null default now(), unique(business_id,request_key)
);
create index mp2_purchases_material_idx on public.mp2_purchases(business_id,material_id);
create index mp2_purchases_supplier_idx on public.mp2_purchases(business_id,supplier_id);
create index mp2_usage_lot_idx on public.mp2_material_usage(business_id,purchase_id);
create index mp2_usage_order_idx on public.mp2_material_usage(order_id);
create index mp2_expenses_order_idx on public.mp2_expenses(order_id);
create index mp2_expenses_business_date_idx on public.mp2_expenses(business_id,created_at);
do $$ declare t text; begin
foreach t in array array['mp2_suppliers','mp2_materials','mp2_purchases','mp2_material_usage','mp2_expenses'] loop
execute format('alter table public.%I enable row level security',t);
execute format('revoke all on public.%I from anon,authenticated',t);
execute format('grant select on public.%I to authenticated',t);
execute format('create policy owner_read on public.%I for select to authenticated using(exists(select 1 from public.mp2_memberships m where m.business_id=%I.business_id and m.user_id=(select auth.uid()) and m.role=''owner''))',t,t);
execute format('create policy owner_insert on public.%I for insert to authenticated with check(created_by=(select auth.uid()) and exists(select 1 from public.mp2_memberships m where m.business_id=%I.business_id and m.user_id=(select auth.uid()) and m.role=''owner''))',t,t);
end loop;end $$;
grant insert(business_id,name) on public.mp2_suppliers to authenticated;
grant insert(business_id,name,unit) on public.mp2_materials to authenticated;
grant insert(business_id,supplier_id,material_id,request_key,quantity,cost_cents,method) on public.mp2_purchases to authenticated;
grant insert(business_id,purchase_id,order_id,request_key,quantity,kind) on public.mp2_material_usage to authenticated;
grant insert(business_id,order_id,request_key,category,description,amount_cents,method) on public.mp2_expenses to authenticated;
create function public.mp2_guard_usage() returns trigger language plpgsql security invoker set search_path='' as $$
declare p public.mp2_purchases%rowtype; used bigint; old_cost bigint; prior public.mp2_material_usage%rowtype;
begin
perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.purchase_id::text,0));
select * into p from public.mp2_purchases where id=new.purchase_id and business_id=new.business_id;
if not found then raise exception 'Lote no disponible';end if;
if new.order_id is not null and not exists(select 1 from public.mp2_orders where request_id=new.order_id and business_id=new.business_id) then raise exception 'Pedido no disponible';end if;
select * into prior from public.mp2_material_usage where business_id=new.business_id and request_key=new.request_key;
if found then
if (prior.purchase_id,prior.order_id,prior.quantity,prior.kind) is distinct from (new.purchase_id,new.order_id,new.quantity,new.kind) then raise exception 'Clave ya utilizada';end if;
new.cost_cents:=prior.cost_cents;return new;
end if;
select coalesce(sum(quantity),0),coalesce(sum(cost_cents),0) into used,old_cost from public.mp2_material_usage where purchase_id=p.id and business_id=p.business_id;
if new.quantity+used>p.quantity then raise exception 'Inventario insuficiente';end if;
new.cost_cents:=floor((used+new.quantity)::numeric*p.cost_cents/p.quantity)::bigint-old_cost;
return new;end;$$;
create trigger mp2_usage_guard before insert on public.mp2_material_usage for each row execute function public.mp2_guard_usage();
create function public.mp2_guard_expense() returns trigger language plpgsql security invoker set search_path='' as $$
begin if new.order_id is not null and not exists(select 1 from public.mp2_orders where request_id=new.order_id and business_id=new.business_id) then raise exception 'Pedido no disponible';end if;return new;end;$$;
create trigger mp2_expense_guard before insert on public.mp2_expenses for each row execute function public.mp2_guard_expense();
revoke execute on function public.mp2_guard_usage(),public.mp2_guard_expense() from public,anon,authenticated;
create view public.mp2_lot_balance with(security_invoker=true) as
select p.id,p.business_id,p.material_id,m.name as material_name,m.unit,s.name as supplier_name,p.quantity,p.cost_cents,p.created_at,p.quantity-coalesce(u.qty,0) as remaining_quantity,p.cost_cents-coalesce(u.cost,0) as remaining_cost_cents
from public.mp2_purchases p join public.mp2_materials m on m.id=p.material_id and m.business_id=p.business_id join public.mp2_suppliers s on s.id=p.supplier_id and s.business_id=p.business_id
left join lateral(select sum(quantity) qty,sum(cost_cents) cost from public.mp2_material_usage where purchase_id=p.id and business_id=p.business_id)u on true;
create view public.mp2_finance_flow with(security_invoker=true) as
select b.id as business_id,method.method,coalesce(p.amount,0)::bigint as received_cents,coalesce(c.amount,0)::bigint as purchases_cents,coalesce(e.amount,0)::bigint as expenses_cents,(coalesce(p.amount,0)-coalesce(c.amount,0)-coalesce(e.amount,0))::bigint as net_flow_cents
from public.mp2_businesses b cross join (values('cash'),('transfer'),('card'),('other'))method(method)
left join lateral(select sum(p.amount_cents) amount from public.mp2_payments p join public.mp2_orders o on o.request_id=p.order_id where o.business_id=b.id and p.method=method.method)p on true
left join lateral(select sum(cost_cents) amount from public.mp2_purchases where business_id=b.id and mp2_purchases.method=method.method)c on true
left join lateral(select sum(amount_cents) amount from public.mp2_expenses where business_id=b.id and mp2_expenses.method=method.method)e on true
where exists(select 1 from public.mp2_memberships m where m.business_id=b.id and m.user_id=(select auth.uid()) and m.role='owner');
create view public.mp2_order_margin with(security_invoker=true) as
select o.request_id,o.business_id,o.folio,o.product_id,o.total_cents,coalesce(u.amount,0)::bigint as material_cost_cents,coalesce(e.amount,0)::bigint as direct_expense_cents,(o.total_cents-coalesce(u.amount,0)-coalesce(e.amount,0))::bigint as contribution_cents
from public.mp2_order_summary o
left join lateral(select sum(cost_cents) amount from public.mp2_material_usage where order_id=o.request_id and business_id=o.business_id)u on true
left join lateral(select sum(amount_cents) amount from public.mp2_expenses where order_id=o.request_id and business_id=o.business_id)e on true
where exists(select 1 from public.mp2_memberships m where m.business_id=o.business_id and m.user_id=(select auth.uid()) and m.role='owner');
revoke all on public.mp2_lot_balance,public.mp2_finance_flow,public.mp2_order_margin from anon,authenticated;
grant select on public.mp2_lot_balance,public.mp2_finance_flow,public.mp2_order_margin to authenticated;
