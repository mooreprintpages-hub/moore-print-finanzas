create table public.mp2_variants(
 business_id uuid not null, product_id text not null, variant_id text not null, label text not null,
 pricing_mode text not null check(pricing_mode in ('fixed','area','length','manual')),
 round_cents integer not null default 1 check(round_cents in (1,100,500)),
 primary key(business_id,product_id,variant_id),
 foreign key(business_id,product_id) references public.mp2_catalog(business_id,product_id)
);
insert into public.mp2_variants(business_id,product_id,variant_id,label,pricing_mode,round_cents)
select business_id,product_id,'standard','Estándar',
case when product_id in ('lona','vinil','micro','rigido','bandera') then 'area' when product_id='dtf' then 'manual' else 'fixed' end,
case when product_id='lona' then 500 else 1 end from public.mp2_catalog;
insert into public.mp2_variants(business_id,product_id,variant_id,label,pricing_mode)
select c.business_id,c.product_id,v.variant_id,v.label,v.mode from public.mp2_catalog c join
(values ('dtf','textil-area','DTF textil por m²','area'),('dtf','textil-metro','DTF textil por metro lineal','length'),('dtf','uv-area','DTF UV por m²','area'),('dtf','uv-metro','DTF UV por metro lineal','length'),('dtf','uv-25x50','DTF UV 25 × 50 cm','fixed'),('dtf','uv-medio','DTF UV medio metro (formato por confirmar)','fixed'),('vinil','corte','Vinil de corte','area'),('vinil','impreso','Vinil impreso','area'),('playera','dtf','Playera DTF','fixed'),('playera','sublimacion','Playera sublimada','fixed'),('sudadera','sin-gorro','Sin gorro','fixed'),('sudadera','con-gorro','Con gorro','fixed'),('sudadera','cierre','Con cierre','fixed'),('mandil','basico','Básico','fixed'),('mandil','personalizado','Personalizado','fixed'),('etiqueta','sticker','Sticker','fixed'),('tarjeta','remision','Nota de remisión','fixed'),('rigido','estireno','Estireno','area'),('rigido','coroplast','Coroplast','area')) v(product_id,variant_id,label,mode) on c.product_id=v.product_id;
alter table public.mp2_tariffs add column variant_id text not null default 'standard';
alter table public.mp2_tariffs add foreign key(business_id,product_id,variant_id) references public.mp2_variants(business_id,product_id,variant_id);
drop index public.mp2_one_active_tariff;
create unique index mp2_one_active_variant_tariff on public.mp2_tariffs(business_id,product_id,variant_id) where active;
alter table public.mp2_requests add column variant_id text not null default 'standard';
alter table public.mp2_requests add foreign key(business_id,product_id,variant_id) references public.mp2_variants(business_id,product_id,variant_id);
alter table public.mp2_requests drop constraint mp2_requests_check;
alter table public.mp2_requests add constraint mp2_request_dimensions_range check((width_mm is null or width_mm between 1 and 100000) and (height_mm is null or height_mm between 1 and 100000));
alter table public.mp2_variants enable row level security;
revoke all on public.mp2_variants from anon,authenticated;
grant select on public.mp2_variants to anon,authenticated;
create policy mp2_variant_read on public.mp2_variants for select to anon,authenticated using(exists(select 1 from public.mp2_catalog c where c.business_id=mp2_variants.business_id and c.product_id=mp2_variants.product_id and c.active));
grant insert(variant_id) on public.mp2_requests to authenticated;
grant insert(business_id,product_id,variant_id,rate_cents) on public.mp2_tariffs to authenticated;
grant update(active) on public.mp2_tariffs to authenticated;
create policy mp2_tariff_owner_read on public.mp2_tariffs for select to authenticated using(exists(select 1 from public.mp2_memberships m where m.business_id=mp2_tariffs.business_id and m.user_id=(select auth.uid()) and m.role='owner'));
create policy mp2_tariff_owner_insert on public.mp2_tariffs for insert to authenticated with check(exists(select 1 from public.mp2_memberships m where m.business_id=mp2_tariffs.business_id and m.user_id=(select auth.uid()) and m.role='owner'));
create policy mp2_tariff_owner_update on public.mp2_tariffs for update to authenticated using(exists(select 1 from public.mp2_memberships m where m.business_id=mp2_tariffs.business_id and m.user_id=(select auth.uid()) and m.role='owner')) with check(exists(select 1 from public.mp2_memberships m where m.business_id=mp2_tariffs.business_id and m.user_id=(select auth.uid()) and m.role='owner'));
create function public.mp2_quote_variant(p_business uuid,p_product text,p_variant text,p_width integer,p_height integer,p_quantity integer)
returns table(tariff_id uuid,piece_cents bigint,total_cents bigint) language plpgsql stable security invoker set search_path='' as $$
declare v public.mp2_variants%rowtype;t public.mp2_tariffs%rowtype; raw numeric; piece bigint;
begin
 select * into v from public.mp2_variants where business_id=p_business and product_id=p_product and variant_id=p_variant;
 if not found then raise exception 'Variante no disponible';end if;
 if p_quantity is null or p_quantity not between 1 and 10000 then raise exception 'Cantidad inválida';end if;
 if v.pricing_mode='area' then
 if p_width is null or p_height is null or p_width not between 1 and 100000 or p_height not between 1 and 100000 then raise exception 'Medidas inválidas';end if;
 elsif v.pricing_mode='length' then
 if p_width is null or p_width not between 1 and 100000 or p_height is not null then raise exception 'Longitud inválida';end if;
 elsif p_width is not null or p_height is not null then raise exception 'No requiere dimensiones';end if;
 select * into t from public.mp2_tariffs where business_id=p_business and product_id=p_product and variant_id=p_variant and active;
 if not found or v.pricing_mode='manual' then return query select null::uuid,null::bigint,null::bigint;return;end if;
 raw:=case v.pricing_mode when 'area' then p_width::numeric*p_height*t.rate_cents/1000000 when 'length' then p_width::numeric*t.rate_cents/1000 else t.rate_cents end;
 piece:=ceil(raw/v.round_cents)::bigint*v.round_cents;
 if piece::numeric*p_quantity>100000000000 then raise exception 'Importe fuera de rango';end if;
 return query select t.id,piece,piece*p_quantity;
end;$$;
revoke execute on function public.mp2_quote_variant(uuid,text,text,integer,integer,integer) from public;
grant execute on function public.mp2_quote_variant(uuid,text,text,integer,integer,integer) to anon,authenticated;
create or replace function public.mp2_price_request() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 select q.tariff_id,q.piece_cents,q.total_cents into new.tariff_id,new.piece_cents,new.total_cents from public.mp2_quote_variant(new.business_id,new.product_id,new.variant_id,new.width_mm,new.height_mm,new.quantity) q;
 return new;
end;$$;
create function public.mp2_set_variant_tariff(p_business uuid,p_product text,p_variant text,p_rate integer) returns uuid language plpgsql security invoker set search_path='' as $$
declare k uuid; mode text;
begin
 if not exists(select 1 from public.mp2_memberships where business_id=p_business and user_id=auth.uid() and role='owner') then raise exception 'Sin permiso';end if;
 select pricing_mode into mode from public.mp2_variants where business_id=p_business and product_id=p_product and variant_id=p_variant;
 if not found or mode='manual' then raise exception 'Variante no admite tarifa';end if;
 if p_rate is not null and p_rate not between 1 and 10000000 then raise exception 'Tarifa inválida';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_business::text||':'||p_product||':'||p_variant,0));
 update public.mp2_tariffs set active=false where business_id=p_business and product_id=p_product and variant_id=p_variant and active;
 if p_rate is not null then insert into public.mp2_tariffs(business_id,product_id,variant_id,rate_cents) values(p_business,p_product,p_variant,p_rate) returning id into k;end if;
 return k;
end;$$;
revoke execute on function public.mp2_set_variant_tariff(uuid,text,text,integer) from public,anon;
grant execute on function public.mp2_set_variant_tariff(uuid,text,text,integer) to authenticated;
create function public.mp2_submit_variant_request(p_business uuid,p_key uuid,p_product text,p_variant text,p_width integer,p_height integer,p_quantity integer,p_notes text,p_expected_tariff uuid)
returns public.mp2_requests language plpgsql security invoker set search_path='' as $$
declare r public.mp2_requests%rowtype;
begin
 if auth.uid() is null then raise exception 'Inicia sesión';end if;
 select * into r from public.mp2_requests where owner_id=auth.uid() and request_key=p_key;
 if not found then
 insert into public.mp2_requests(business_id,request_key,product_id,variant_id,width_mm,height_mm,quantity,notes) values(p_business,p_key,p_product,p_variant,p_width,p_height,p_quantity,coalesce(p_notes,'')) on conflict(owner_id,request_key) do nothing;
 select * into strict r from public.mp2_requests where owner_id=auth.uid() and request_key=p_key;
 end if;
 if (r.business_id,r.product_id,r.variant_id,r.width_mm,r.height_mm,r.quantity,r.notes,r.tariff_id) is distinct from (p_business,p_product,p_variant,p_width,p_height,p_quantity,coalesce(p_notes,''),p_expected_tariff) then raise exception 'La cotización cambió; verifica precio y datos';end if;
 return r;
end;$$;
revoke execute on function public.mp2_submit_variant_request(uuid,uuid,text,text,integer,integer,integer,text,uuid) from public,anon;
grant execute on function public.mp2_submit_variant_request(uuid,uuid,text,text,integer,integer,integer,text,uuid) to authenticated;

