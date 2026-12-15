alter table public.mp2_orders
 add column work_description text check(work_description is null or char_length(trim(work_description)) between 1 and 500),
 add column blocked_reason text check(blocked_reason in ('material','customer','supplier','other')),
 add column blocked_note text check(blocked_note is null or char_length(blocked_note)<=250),
 add constraint mp2_block_note_consistency check(blocked_reason is not null or blocked_note is null),
 add constraint mp2_delivered_not_blocked check(stage<>'delivered' or blocked_reason is null);
grant update(work_description,due_date,blocked_reason,blocked_note) on public.mp2_orders to authenticated;
create or replace function public.mp2_guard_order() returns trigger language plpgsql set search_path='' as $$
declare r public.mp2_requests%rowtype;
begin
 if tg_op='INSERT' then
  select * into r from public.mp2_requests where id=new.request_id and business_id=new.business_id and status='accepted';
  if not found then raise exception 'Solicitud no aceptada';end if;
  if r.total_cents is not null and new.total_cents is distinct from r.total_cents then raise exception 'Precio histórico no coincide';end if;
  if r.total_cents is null and not exists(select 1 from public.mp2_memberships m where m.business_id=new.business_id and m.user_id=auth.uid() and m.role='owner') then raise exception 'Solo propietario puede fijar precio manual';end if;
 else
  if (new.work_description,new.due_date) is distinct from (old.work_description,old.due_date) then
   if old.stage='delivered' then raise exception 'Pedido entregado no editable';end if;
   if not exists(select 1 from public.mp2_memberships m where m.business_id=new.business_id and m.user_id=auth.uid() and m.role='owner') then raise exception 'Solo propietario edita el pedido';end if;
  end if;
  if new.stage is distinct from old.stage then
   if old.blocked_reason is not null or new.blocked_reason is not null then raise exception 'Reanuda el pedido antes de avanzar';end if;
   if not ((old.stage='design' and new.stage='approved') or (old.stage='approved' and new.stage='production') or (old.stage='production' and new.stage='ready') or (old.stage='ready' and new.stage='delivered')) then raise exception 'Transición no permitida';end if;
  end if;
  new.updated_at=clock_timestamp();new.updated_by=auth.uid();
 end if;return new;
end;$$;
create table public.mp2_order_events(
 id bigint generated always as identity primary key,
 business_id uuid not null references public.mp2_businesses(id),
 order_id uuid not null references public.mp2_orders(request_id),
 actor_id uuid not null references auth.users(id),
 action text not null check(action in ('created','updated')),
 before_state jsonb,after_state jsonb not null,
 created_at timestamptz not null default clock_timestamp()
);
create index mp2_order_events_order_idx on public.mp2_order_events(order_id,id desc);
alter table public.mp2_order_events enable row level security;
revoke all on public.mp2_order_events from public,anon,authenticated;
grant select on public.mp2_order_events to authenticated;
create policy mp2_order_events_staff on public.mp2_order_events for select to authenticated using(exists(select 1 from public.mp2_memberships m where m.business_id=mp2_order_events.business_id and m.user_id=(select auth.uid())));
create schema if not exists mp2_private;
revoke all on schema mp2_private from public,anon,authenticated;
create function mp2_private.log_order_change() returns trigger language plpgsql security definer set search_path='' as $$
declare previous jsonb;current_state jsonb;
begin
 current_state=jsonb_build_object('stage',new.stage,'due_date',new.due_date,'description',new.work_description,'blocked_reason',new.blocked_reason,'blocked_note',new.blocked_note);
 if tg_op='UPDATE' then
 previous=jsonb_build_object('stage',old.stage,'due_date',old.due_date,'description',old.work_description,'blocked_reason',old.blocked_reason,'blocked_note',old.blocked_note);
 if previous=current_state then return new;end if;
 end if;
 insert into public.mp2_order_events(business_id,order_id,actor_id,action,before_state,after_state) values(new.business_id,new.request_id,auth.uid(),case when tg_op='INSERT' then 'created' else 'updated' end,previous,current_state);
 return new;
end;$$;
revoke all on function mp2_private.log_order_change() from public,anon,authenticated;
create trigger mp2_order_audit after insert or update on public.mp2_orders for each row execute function mp2_private.log_order_change();
create or replace view public.mp2_order_summary with(security_invoker=true) as select o.request_id,o.business_id,o.client_id,c.name as client_name,r.folio,r.product_id,r.quantity,o.total_cents,o.due_date,o.stage,o.created_at,coalesce(p.paid_cents,0)::bigint as paid_cents,(o.total_cents-coalesce(p.paid_cents,0))::bigint as balance_cents,coalesce(o.work_description,r.notes) as description,r.variant_id,r.width_mm,r.height_mm,o.blocked_reason,o.blocked_note,o.updated_at,c.phone as client_phone
from public.mp2_orders o join public.mp2_requests r on r.id=o.request_id join public.mp2_clients c on c.id=o.client_id and c.business_id=o.business_id left join lateral(select sum(amount_cents) as paid_cents from public.mp2_payments where order_id=o.request_id)p on true;
