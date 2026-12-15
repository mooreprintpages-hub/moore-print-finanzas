-- Internal-only access for the reconstructed Moore Print test schema.
revoke select on public.mp2_businesses,public.mp2_catalog,public.mp2_variants,public.mp2_tariffs from anon;
revoke execute on function public.mp2_quote_variant(uuid,text,text,integer,integer,integer) from anon;
revoke execute on function public.mp2_submit_request(uuid,uuid,text,integer,integer,integer,text),public.mp2_submit_variant_request(uuid,uuid,text,text,integer,integer,integer,text,uuid) from authenticated;
drop policy mp2_business_read on public.mp2_businesses;
create policy mp2_business_staff on public.mp2_businesses for select to authenticated using(exists(select 1 from public.mp2_memberships m where m.business_id=mp2_businesses.id and m.user_id=(select auth.uid())));
drop policy mp2_catalog_active on public.mp2_catalog;
create policy mp2_catalog_staff on public.mp2_catalog for select to authenticated using(active and exists(select 1 from public.mp2_memberships m where m.business_id=mp2_catalog.business_id and m.user_id=(select auth.uid())));
drop policy mp2_variant_read on public.mp2_variants;
create policy mp2_variant_staff on public.mp2_variants for select to authenticated using(exists(select 1 from public.mp2_catalog c where c.business_id=mp2_variants.business_id and c.product_id=mp2_variants.product_id and c.active));
drop policy mp2_tariffs_active on public.mp2_tariffs;
create policy mp2_tariffs_staff on public.mp2_tariffs for select to authenticated using(active and exists(select 1 from public.mp2_memberships m where m.business_id=mp2_tariffs.business_id and m.user_id=(select auth.uid())));
drop policy mp2_request_read on public.mp2_requests;
create policy mp2_request_staff_read on public.mp2_requests for select to authenticated using(exists(select 1 from public.mp2_memberships m where m.business_id=mp2_requests.business_id and m.user_id=(select auth.uid())));
drop policy mp2_request_insert on public.mp2_requests;
create policy mp2_request_staff_insert on public.mp2_requests for insert to authenticated with check(owner_id=(select auth.uid()) and status='pending' and exists(select 1 from public.mp2_catalog c where c.business_id=mp2_requests.business_id and c.product_id=mp2_requests.product_id and c.active) and exists(select 1 from public.mp2_memberships m where m.business_id=mp2_requests.business_id and m.user_id=(select auth.uid())));
create function public.mp2_new_internal_order(p_business uuid,p_key uuid,p_product text,p_variant text,p_width integer,p_height integer,p_quantity integer,p_notes text,p_expected_tariff uuid,p_total bigint,p_client uuid,p_client_name text,p_phone text,p_due date,p_advance bigint,p_method text)
returns table(order_id uuid,folio text) language plpgsql security invoker set search_path='' as $$
declare r public.mp2_requests%rowtype;o public.mp2_orders%rowtype;c public.mp2_clients%rowtype;pay public.mp2_payments%rowtype;staff_role text;cid uuid;
begin
 select m.role into staff_role from public.mp2_memberships m where m.business_id=p_business and m.user_id=auth.uid();
 if not found then raise exception 'Sin acceso al negocio';end if;
 if p_key is null or p_due is null or p_total is null or p_total not between 1 and 100000000000 or p_advance is null or p_advance<0 or p_advance>p_total then raise exception 'Datos de pedido inválidos';end if;
 if p_advance>0 and (staff_role<>'owner' or p_method is null or p_method not in ('cash','transfer','card','other')) then raise exception 'Cobro no autorizado o método inválido';end if;
 if p_client is null and (p_client_name is null or char_length(trim(p_client_name)) not between 1 and 100 or char_length(coalesce(p_phone,''))>30) then raise exception 'Cliente inválido';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(auth.uid()::text||':'||p_key::text,0));
 select * into r from public.mp2_requests q where q.owner_id=auth.uid() and q.request_key=p_key;
 if found then
 select * into strict o from public.mp2_orders where request_id=r.id;
 if (r.business_id,r.product_id,r.variant_id,r.width_mm,r.height_mm,r.quantity,r.notes,r.tariff_id,o.total_cents,o.due_date) is distinct from (p_business,p_product,p_variant,p_width,p_height,p_quantity,coalesce(p_notes,''),p_expected_tariff,p_total,p_due) then raise exception 'La clave corresponde a otro pedido';end if;
 select * into strict c from public.mp2_clients where id=o.client_id and business_id=p_business;
 if (p_client is not null and p_client<>c.id) or (p_client is null and (c.name,c.phone) is distinct from (trim(p_client_name),nullif(trim(coalesce(p_phone,'')),''))) then raise exception 'El cliente no coincide';end if;
 select * into pay from public.mp2_payments where mp2_payments.order_id=r.id and request_key=p_key;
 if p_advance>0 then
 if not found or (pay.amount_cents,pay.method) is distinct from (p_advance,p_method) then raise exception 'El anticipo no coincide';end if;
 elsif found then raise exception 'El anticipo no coincide';end if;
 return query select r.id,r.folio;return;
 end if;
 insert into public.mp2_requests(business_id,request_key,product_id,variant_id,width_mm,height_mm,quantity,notes) values(p_business,p_key,p_product,p_variant,p_width,p_height,p_quantity,coalesce(p_notes,'')) returning * into r;
 if r.tariff_id is distinct from p_expected_tariff or (r.total_cents is not null and r.total_cents<>p_total) then raise exception 'La tarifa cambió; cotiza de nuevo';end if;
 if r.total_cents is null and staff_role<>'owner' then raise exception 'Solo propietario fija precio manual';end if;
 if p_client is null then
 insert into public.mp2_clients(business_id,name,phone) values(p_business,trim(p_client_name),nullif(trim(coalesce(p_phone,'')),'')) returning id into cid;
 else
 select id into cid from public.mp2_clients where id=p_client and business_id=p_business;
 if not found then raise exception 'Cliente no disponible';end if;
 end if;
 update public.mp2_requests set status='accepted' where id=r.id;
 o:=public.mp2_create_order(r.id,cid,p_total,p_due);
 if p_advance>0 then pay:=public.mp2_record_payment(r.id,p_key,p_advance,p_method);end if;
 return query select r.id,r.folio;
end;$$;
revoke execute on function public.mp2_new_internal_order(uuid,uuid,text,text,integer,integer,integer,text,uuid,bigint,uuid,text,text,date,bigint,text) from public,anon;
grant execute on function public.mp2_new_internal_order(uuid,uuid,text,text,integer,integer,integer,text,uuid,bigint,uuid,text,text,date,bigint,text) to authenticated;
