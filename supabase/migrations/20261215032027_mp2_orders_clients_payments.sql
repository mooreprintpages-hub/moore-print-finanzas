create table public.mp2_clients (
 id uuid primary key default gen_random_uuid(), business_id uuid not null references public.mp2_businesses(id), name text not null check(char_length(trim(name)) between 1 and 100), phone text check(char_length(phone)<=30), created_by uuid not null default auth.uid() references auth.users(id), created_at timestamptz not null default now(), unique(business_id,id)
);
create table public.mp2_orders (
 request_id uuid primary key references public.mp2_requests(id), business_id uuid not null references public.mp2_businesses(id), client_id uuid not null, total_cents bigint not null check(total_cents between 1 and 100000000000), due_date date not null, stage text not null default 'design' check(stage in ('design','approved','production','ready','delivered')), created_by uuid not null default auth.uid() references auth.users(id), updated_by uuid not null default auth.uid() references auth.users(id), created_at timestamptz not null default now(), updated_at timestamptz not null default now(), foreign key(business_id,client_id) references public.mp2_clients(business_id,id)
);
create table public.mp2_payments (
 id uuid primary key default gen_random_uuid(), order_id uuid not null references public.mp2_orders(request_id), request_key uuid not null, amount_cents bigint not null check(amount_cents between 1 and 100000000000), method text not null check(method in ('cash','transfer','card','other')), created_by uuid not null default auth.uid() references auth.users(id), created_at timestamptz not null default now(), unique(order_id,request_key)
);
create index mp2_clients_business_name on public.mp2_clients(business_id,name);
create index mp2_orders_business_stage on public.mp2_orders(business_id,stage,due_date);
create index mp2_orders_client on public.mp2_orders(business_id,client_id);
alter table public.mp2_clients enable row level security;
alter table public.mp2_orders enable row level security;
alter table public.mp2_payments enable row level security;
revoke all on public.mp2_clients,public.mp2_orders,public.mp2_payments from anon,authenticated;
grant select on public.mp2_clients,public.mp2_orders,public.mp2_payments to authenticated;
grant insert(business_id,name,phone) on public.mp2_clients to authenticated;
grant insert(request_id,business_id,client_id,total_cents,due_date) on public.mp2_orders to authenticated;
grant update(stage) on public.mp2_orders to authenticated;
grant insert(order_id,request_key,amount_cents,method) on public.mp2_payments to authenticated;
create policy mp2_clients_staff_read on public.mp2_clients for select to authenticated using(exists(select 1 from public.mp2_memberships m where m.business_id=mp2_clients.business_id and m.user_id=(select auth.uid())));
create policy mp2_clients_staff_insert on public.mp2_clients for insert to authenticated with check(created_by=(select auth.uid()) and exists(select 1 from public.mp2_memberships m where m.business_id=mp2_clients.business_id and m.user_id=(select auth.uid())));
create policy mp2_orders_staff_read on public.mp2_orders for select to authenticated using(exists(select 1 from public.mp2_memberships m where m.business_id=mp2_orders.business_id and m.user_id=(select auth.uid())));
create policy mp2_orders_staff_insert on public.mp2_orders for insert to authenticated with check(created_by=(select auth.uid()) and exists(select 1 from public.mp2_memberships m where m.business_id=mp2_orders.business_id and m.user_id=(select auth.uid())));
create policy mp2_orders_staff_update on public.mp2_orders for update to authenticated using(exists(select 1 from public.mp2_memberships m where m.business_id=mp2_orders.business_id and m.user_id=(select auth.uid()))) with check(exists(select 1 from public.mp2_memberships m where m.business_id=mp2_orders.business_id and m.user_id=(select auth.uid())));
create policy mp2_payments_staff_read on public.mp2_payments for select to authenticated using(exists(select 1 from public.mp2_orders o where o.request_id=mp2_payments.order_id));
create policy mp2_payments_owner_insert on public.mp2_payments for insert to authenticated with check(created_by=(select auth.uid()) and exists(select 1 from public.mp2_orders o join public.mp2_memberships m on m.business_id=o.business_id where o.request_id=mp2_payments.order_id and m.user_id=(select auth.uid()) and m.role='owner'));
create function public.mp2_guard_order() returns trigger language plpgsql security invoker set search_path='' as $$
declare r public.mp2_requests%rowtype;
begin
 if tg_op='INSERT' then
 select * into r from public.mp2_requests where id=new.request_id and business_id=new.business_id and status='accepted';
 if not found then raise exception 'Solicitud no aceptada'; end if;
 if r.total_cents is not null and new.total_cents is distinct from r.total_cents then raise exception 'Precio histórico no coincide'; end if;
 if r.total_cents is null and not exists(select 1 from public.mp2_memberships m where m.business_id=new.business_id and m.user_id=auth.uid() and m.role='owner') then raise exception 'Solo propietario puede fijar precio manual'; end if;
 else
 if new.stage is distinct from old.stage and not ((old.stage='design' and new.stage='approved') or (old.stage='approved' and new.stage='production') or (old.stage='production' and new.stage='ready') or (old.stage='ready' and new.stage='delivered')) then raise exception 'Transición no permitida'; end if;
 new.updated_at=now();new.updated_by=auth.uid();
 end if;return new;
end;$$;
revoke execute on function public.mp2_guard_order() from public,anon,authenticated;
create trigger mp2_order_guard before insert or update on public.mp2_orders for each row execute function public.mp2_guard_order();
create function public.mp2_guard_payment() returns trigger language plpgsql security invoker set search_path='' as $$
declare o public.mp2_orders%rowtype; paid numeric;
begin
 select * into o from public.mp2_orders where request_id=new.order_id for update;
 if not found then raise exception 'Pedido no disponible';end if;
 select coalesce(sum(amount_cents),0) into paid from public.mp2_payments where order_id=new.order_id;
 if paid+new.amount_cents>o.total_cents then raise exception 'Pago supera saldo';end if;
 return new;
end;$$;
revoke execute on function public.mp2_guard_payment() from public,anon,authenticated;
create trigger mp2_payment_guard before insert on public.mp2_payments for each row execute function public.mp2_guard_payment();
create function public.mp2_create_order(p_request uuid,p_client uuid,p_total bigint,p_due date) returns public.mp2_orders language plpgsql security invoker set search_path='' as $$
declare r public.mp2_requests%rowtype;o public.mp2_orders%rowtype;
begin
 select * into r from public.mp2_requests where id=p_request and status='accepted';
 if not found then raise exception 'Solicitud no aceptada';end if;
 insert into public.mp2_orders(request_id,business_id,client_id,total_cents,due_date) values(r.id,r.business_id,p_client,p_total,p_due) on conflict(request_id) do nothing;
 select * into strict o from public.mp2_orders where request_id=p_request;
 if (o.client_id,o.total_cents,o.due_date) is distinct from (p_client,p_total,p_due) then raise exception 'Pedido existente con datos distintos';end if;return o;
end;$$;
create function public.mp2_record_payment(p_order uuid,p_key uuid,p_amount bigint,p_method text) returns public.mp2_payments language plpgsql security invoker set search_path='' as $$
declare o public.mp2_orders%rowtype;p public.mp2_payments%rowtype;
begin
 select * into o from public.mp2_orders where request_id=p_order for update;
 if not found or not exists(select 1 from public.mp2_memberships m where m.business_id=o.business_id and m.user_id=auth.uid() and m.role='owner') then raise exception 'Sin permiso de cobro';end if;
 select * into p from public.mp2_payments where order_id=p_order and request_key=p_key;
 if not found then insert into public.mp2_payments(order_id,request_key,amount_cents,method) values(p_order,p_key,p_amount,p_method) returning * into p;end if;
 if (p.amount_cents,p.method) is distinct from (p_amount,p_method) then raise exception 'Clave de pago ya utilizada';end if;return p;
end;$$;
revoke execute on function public.mp2_create_order(uuid,uuid,bigint,date),public.mp2_record_payment(uuid,uuid,bigint,text) from public,anon;
grant execute on function public.mp2_create_order(uuid,uuid,bigint,date),public.mp2_record_payment(uuid,uuid,bigint,text) to authenticated;
create view public.mp2_order_summary with(security_invoker=true) as select o.request_id,o.business_id,o.client_id,c.name as client_name,r.folio,r.product_id,r.quantity,o.total_cents,o.due_date,o.stage,o.created_at,coalesce(p.paid_cents,0)::bigint as paid_cents,(o.total_cents-coalesce(p.paid_cents,0))::bigint as balance_cents from public.mp2_orders o join public.mp2_requests r on r.id=o.request_id join public.mp2_clients c on c.id=o.client_id and c.business_id=o.business_id left join lateral(select sum(amount_cents) as paid_cents from public.mp2_payments where order_id=o.request_id)p on true;
revoke all on public.mp2_order_summary from anon,authenticated;
grant select on public.mp2_order_summary to authenticated;
