create table public.mp2_businesses (id uuid primary key default gen_random_uuid(), code text not null unique, name text not null);
create table public.mp2_memberships (business_id uuid not null references public.mp2_businesses(id), user_id uuid not null references auth.users(id) on delete cascade, role text not null check(role in ('owner','employee')), primary key(business_id,user_id));
create table public.mp2_catalog (business_id uuid not null references public.mp2_businesses(id), product_id text not null, name text not null, category text not null, active boolean not null default true, primary key(business_id,product_id));
create table public.mp2_tariffs (id uuid primary key default gen_random_uuid(), business_id uuid not null, product_id text not null, rate_cents integer not null check(rate_cents between 1 and 10000000), active boolean not null default true, created_at timestamptz not null default now(), foreign key(business_id,product_id) references public.mp2_catalog(business_id,product_id));
create unique index mp2_one_active_tariff on public.mp2_tariffs(business_id,product_id) where active;
create table public.mp2_requests (id uuid primary key default gen_random_uuid(), folio text not null unique default ('MP-'||upper(replace(gen_random_uuid()::text,'-',''))), business_id uuid not null, owner_id uuid not null default auth.uid() references auth.users(id), request_key uuid not null, product_id text not null, width_mm integer, height_mm integer, quantity integer not null check(quantity between 1 and 10000), notes text not null default '' check(char_length(notes)<=500), tariff_id uuid references public.mp2_tariffs(id), piece_cents bigint, total_cents bigint, status text not null default 'pending' check(status in ('pending','accepted','cancelled')), created_at timestamptz not null default now(), unique(owner_id,request_key), foreign key(business_id,product_id) references public.mp2_catalog(business_id,product_id), check((product_id='lona' and width_mm between 1 and 100000 and height_mm between 1 and 100000 and width_mm is not null and height_mm is not null) or (product_id<>'lona' and width_mm is null and height_mm is null)));
create index mp2_memberships_user on public.mp2_memberships(user_id);
create index mp2_requests_business_status on public.mp2_requests(business_id,status,created_at desc);
create index mp2_requests_tariff on public.mp2_requests(tariff_id);
create index mp2_requests_product on public.mp2_requests(business_id,product_id);
alter table public.mp2_businesses enable row level security;
alter table public.mp2_memberships enable row level security;
alter table public.mp2_catalog enable row level security;
alter table public.mp2_tariffs enable row level security;
alter table public.mp2_requests enable row level security;
revoke all on public.mp2_businesses,public.mp2_memberships,public.mp2_catalog,public.mp2_tariffs,public.mp2_requests from anon,authenticated;
grant select on public.mp2_businesses,public.mp2_catalog,public.mp2_tariffs to anon,authenticated;
grant select on public.mp2_memberships,public.mp2_requests to authenticated;
grant insert(business_id,request_key,product_id,width_mm,height_mm,quantity,notes) on public.mp2_requests to authenticated;
grant update(status) on public.mp2_requests to authenticated;
create policy mp2_business_read on public.mp2_businesses for select to anon,authenticated using(true);
create policy mp2_membership_self on public.mp2_memberships for select to authenticated using(user_id=(select auth.uid()));
create policy mp2_catalog_active on public.mp2_catalog for select to anon,authenticated using(active);
create policy mp2_tariffs_active on public.mp2_tariffs for select to anon,authenticated using(active);
create policy mp2_request_read on public.mp2_requests for select to authenticated using(owner_id=(select auth.uid()) or exists(select 1 from public.mp2_memberships m where m.business_id=mp2_requests.business_id and m.user_id=(select auth.uid())));
create policy mp2_request_insert on public.mp2_requests for insert to authenticated with check(owner_id=(select auth.uid()) and status='pending' and exists(select 1 from public.mp2_catalog c where c.business_id=mp2_requests.business_id and c.product_id=mp2_requests.product_id and c.active));
create policy mp2_request_staff_update on public.mp2_requests for update to authenticated using(status='pending' and exists(select 1 from public.mp2_memberships m where m.business_id=mp2_requests.business_id and m.user_id=(select auth.uid()))) with check(status in ('accepted','cancelled') and exists(select 1 from public.mp2_memberships m where m.business_id=mp2_requests.business_id and m.user_id=(select auth.uid())));
create function public.mp2_price_request() returns trigger language plpgsql security invoker set search_path='' as $$
declare t public.mp2_tariffs%rowtype;
begin
 if new.product_id='lona' then
 select * into t from public.mp2_tariffs where business_id=new.business_id and product_id=new.product_id and active;
 if not found then raise exception 'Tarifa no disponible'; end if;
 new.tariff_id:=t.id;
 new.piece_cents:=ceil((new.width_mm::numeric*new.height_mm*t.rate_cents)/500000000)*500;
 new.total_cents:=new.piece_cents*new.quantity;
 else new.tariff_id:=null;new.piece_cents:=null;new.total_cents:=null;end if;
 return new;
end;$$;
revoke execute on function public.mp2_price_request() from public,anon,authenticated;
create trigger mp2_price_before_insert before insert on public.mp2_requests for each row execute function public.mp2_price_request();
create function public.mp2_submit_request(p_business uuid,p_key uuid,p_product text,p_width integer,p_height integer,p_quantity integer,p_notes text) returns public.mp2_requests language plpgsql security invoker set search_path='' as $$
declare r public.mp2_requests%rowtype;
begin
 if auth.uid() is null then raise exception 'Inicia sesión';end if;
 select * into r from public.mp2_requests where owner_id=auth.uid() and request_key=p_key;
 if not found then
 insert into public.mp2_requests(business_id,request_key,product_id,width_mm,height_mm,quantity,notes) values(p_business,p_key,p_product,p_width,p_height,p_quantity,coalesce(p_notes,'')) on conflict(owner_id,request_key) do nothing;
 select * into strict r from public.mp2_requests where owner_id=auth.uid() and request_key=p_key;
 end if;
 if (r.business_id,r.product_id,r.width_mm,r.height_mm,r.quantity,r.notes) is distinct from (p_business,p_product,p_width,p_height,p_quantity,coalesce(p_notes,'')) then raise exception 'La clave ya pertenece a otra solicitud';end if;
 return r;
end;$$;
revoke execute on function public.mp2_submit_request(uuid,uuid,text,integer,integer,integer,text) from public,anon;
grant execute on function public.mp2_submit_request(uuid,uuid,text,integer,integer,integer,text) to authenticated;
insert into public.mp2_businesses(code,name) values('moore-print','Moore Print Pruebas');
-- Owner membership is provisioned separately by a project administrator.
insert into public.mp2_catalog(business_id,product_id,name,category) select b.id,v.id,v.name,v.category from public.mp2_businesses b cross join (values ('lona','Lonas','Gran formato'),('vinil','Vinil impreso y de corte','Gran formato'),('micro','Microperforado','Gran formato'),('dtf','DTF textil y UV','Personalización'),('playera','Playeras','Textiles'),('sudadera','Sudaderas','Textiles'),('mandil','Mandiles','Textiles'),('frazada','Frazadas','Textiles'),('taza','Tazas','Personalización'),('etiqueta','Etiquetas y stickers','Impresos'),('rigido','Estireno y coroplast','Gran formato'),('tarjeta','Tarjetas y notas de remisión','Impresos'),('gorra','Gorras','Textiles'),('bandera','Banderas','Gran formato')) v(id,name,category) where b.code='moore-print';
insert into public.mp2_tariffs(business_id,product_id,rate_cents) select id,'lona',8500 from public.mp2_businesses where code='moore-print';
