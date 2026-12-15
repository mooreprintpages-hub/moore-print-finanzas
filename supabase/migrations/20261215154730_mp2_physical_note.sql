alter table public.mp2_orders add column physical_note text check(physical_note is null or (char_length(physical_note) between 1 and 40 and physical_note=btrim(physical_note) and physical_note !~ '[[:cntrl:]]'));
grant update(physical_note) on public.mp2_orders to authenticated;
create or replace function public.mp2_guard_order() returns trigger language plpgsql set search_path='' as $$
declare r public.mp2_requests%rowtype;
begin
 if tg_op='INSERT' then
  select * into r from public.mp2_requests where id=new.request_id and business_id=new.business_id and status='accepted';
  if not found then raise exception 'Solicitud no aceptada';end if;
  if r.total_cents is not null and new.total_cents is distinct from r.total_cents then raise exception 'Precio histórico no coincide';end if;
  if r.total_cents is null and not exists(select 1 from public.mp2_memberships m where m.business_id=new.business_id and m.user_id=auth.uid() and m.role='owner') then raise exception 'Solo propietario puede fijar precio manual';end if;
 else
  if (new.work_description,new.due_date,new.physical_note) is distinct from (old.work_description,old.due_date,old.physical_note) then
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

create or replace function mp2_private.log_order_change() returns trigger language plpgsql security definer set search_path='' as $$
declare previous jsonb;current_state jsonb;
begin
 current_state=jsonb_build_object('stage',new.stage,'due_date',new.due_date,'description',new.work_description,'blocked_reason',new.blocked_reason,'blocked_note',new.blocked_note,'physical_note',new.physical_note);
 if tg_op='UPDATE' then
 previous=jsonb_build_object('stage',old.stage,'due_date',old.due_date,'description',old.work_description,'blocked_reason',old.blocked_reason,'blocked_note',old.blocked_note,'physical_note',old.physical_note);
 if previous=current_state then return new;end if;
 end if;
 insert into public.mp2_order_events(business_id,order_id,actor_id,action,before_state,after_state) values(new.business_id,new.request_id,auth.uid(),case when tg_op='INSERT' then 'created' else 'updated' end,previous,current_state);
 return new;
end;$$;

create or replace view public.mp2_order_summary with(security_invoker=true) as select o.request_id,o.business_id,o.client_id,c.name as client_name,r.folio,r.product_id,r.quantity,o.total_cents,o.due_date,o.stage,o.created_at,coalesce(p.paid_cents,0)::bigint as paid_cents,(o.total_cents-coalesce(p.paid_cents,0))::bigint as balance_cents,coalesce(o.work_description,r.notes) as description,r.variant_id,r.width_mm,r.height_mm,o.blocked_reason,o.blocked_note,o.updated_at,c.phone as client_phone,o.physical_note
from public.mp2_orders o join public.mp2_requests r on r.id=o.request_id join public.mp2_clients c on c.id=o.client_id and c.business_id=o.business_id left join lateral(select sum(amount_cents) as paid_cents from public.mp2_payments where order_id=o.request_id)p on true;

create function public.mp2_new_internal_order_with_note(p_business uuid,p_key uuid,p_product text,p_variant text,p_width integer,p_height integer,p_quantity integer,p_notes text,p_expected_tariff uuid,p_total bigint,p_client uuid,p_client_name text,p_phone text,p_due date,p_advance bigint,p_method text,p_physical_note text)
returns table(order_id uuid,folio text) language plpgsql security invoker set search_path='' as $$
declare existing uuid; result_row record; note text:=nullif(btrim(p_physical_note),''); saved text;
begin
 if not exists(select 1 from public.mp2_memberships m where m.business_id=p_business and m.user_id=auth.uid() and m.role='owner') then raise exception 'Solo propietario registra nota física'; end if;
 if note is null or char_length(note)>40 or note ~ '[[:cntrl:]]' then raise exception 'Número de nota inválido'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(auth.uid()::text||':'||p_key::text,0));
 select r.id into existing from public.mp2_requests r where r.owner_id=auth.uid() and r.request_key=p_key;
 select * into strict result_row from public.mp2_new_internal_order(p_business,p_key,p_product,p_variant,p_width,p_height,p_quantity,p_notes,p_expected_tariff,p_total,p_client,p_client_name,p_phone,p_due,p_advance,p_method);
 if existing is null then
 update public.mp2_orders o set physical_note=note where o.request_id=result_row.order_id and o.business_id=p_business;
 if not found then raise exception 'No se confirmó la nota física';end if;
 else
 select o.physical_note into saved from public.mp2_orders o where o.request_id=result_row.order_id and o.business_id=p_business;
 if not found or saved is distinct from note then raise exception 'La nota física no coincide con el pedido existente'; end if;
 end if;
 return query select result_row.order_id::uuid,result_row.folio::text;
end;$$;
revoke all on function public.mp2_new_internal_order_with_note(uuid,uuid,text,text,integer,integer,integer,text,uuid,bigint,uuid,text,text,date,bigint,text,text) from public,anon,authenticated;
grant execute on function public.mp2_new_internal_order_with_note(uuid,uuid,text,text,integer,integer,integer,text,uuid,bigint,uuid,text,text,date,bigint,text,text) to authenticated;
;
