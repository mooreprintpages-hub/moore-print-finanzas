-- Isolated staging schema. Run after the staff approval migration.
begin;
create table mp_staff.test_order(
 folio text primary key,
 payload jsonb not null,
 rev bigint not null default 1,
 created_by uuid not null,
 updated_at timestamptz not null default now()
);
alter table mp_staff.test_order enable row level security;
revoke all on mp_staff.test_order from public, anon, authenticated;

create function mp_staff.test_price(sku text, qty int, w numeric, h numeric)
returns integer language sql stable set search_path='' as $$
 select case sku when 'taza' then case when qty>=36 then 3500 else 5500 end
  when 'frazada' then 19500 when 'playera' then case when qty>=12 then 16500 else 25000 end
  when 'sudadera' then case when qty>=12 then 45000 else 55000 end
  when 'lona' then case when w between 0.01 and 999.99 and h between 0.01 and 999.99
    and scale(w)<=2 and scale(h)<=2 then (ceil(w*h*17)*500)::int end
  when 'dtf100' then 25000 when 'dtf50' then 16000 when 'vinil' then 25000 when 'vinilc' then 48000
  when 'tabad' then 4500 when 'tabadc' then 8500 when 'tab' then 4500 end;
$$;
create function mp_staff.order_list() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if mp_staff.my_role() is null then raise insufficient_privilege using message='Acceso pendiente o suspendido'; end if;
 return coalesce((select jsonb_agg(t.payload || jsonb_build_object('revision',t.rev) order by t.updated_at desc, t.folio)
 from mp_staff.test_order t),'[]'::jsonb);
end;
$$;
create function mp_staff.order_write(p_action text,p_folio text,p_expected bigint,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor uuid := auth.uid();
 staff_role text := mp_staff.my_role();
 f text := upper(trim(p_folio));
 o mp_staff.test_order%rowtype;
 row_line record;
 items jsonb := '[]'::jsonb;
 body jsonb;
 name_text text;
 qty_int int;
 cents int;
 base_cents int;
 subtotal bigint := 0;
 paid_a bigint;
 paid_f bigint;
 money_due bigint;
 status_text text;
 today date := (now() at time zone 'America/Mexico_City')::date;
 requested_date date;
 point_text text;
 note_text text;
begin
 if staff_role is null then raise insufficient_privilege using message='Acceso pendiente o suspendido'; end if;
 if f is null or f !~ '^[A-Z0-9][A-Z0-9-]{0,23}$' or jsonb_typeof(p_data) is distinct from 'object' then
   raise invalid_parameter_value using message='Folio o datos inválidos';
 end if;
 if p_action in ('create','schedule') then
   point_text := coalesce(p_data->>'point','');
   note_text := coalesce(p_data->>'note','');
   if point_text not in ('','Local · con cita previa','Rectoría','Gran Plaza Toluca','Sauces','Plaza Santín') or length(note_text)>240 then
     raise invalid_parameter_value using message='Entrega u observaciones inválidas';
   end if;
   if nullif(p_data->>'date','') is not null then
     if p_data->>'date' !~ '^\d{4}-\d{2}-\d{2}$' then raise invalid_parameter_value using message='Fecha inválida'; end if;
     requested_date := (p_data->>'date')::date;
   end if;
 end if;
 if p_action='create' then
   if staff_role not in ('owner','encargado','mostrador') then raise insufficient_privilege using message='Tu rol no puede crear pedidos'; end if;
   if p_expected is not null or jsonb_typeof(p_data->'items') is distinct from 'array'
      or length(trim(coalesce(p_data->>'client',''))) not between 1 and 85
      or length(coalesce(p_data->>'phone',''))>22 then raise invalid_parameter_value using message='Revisa cliente y productos'; end if;
   if jsonb_array_length(p_data->'items') not between 1 and 24 then raise invalid_parameter_value using message='Revisa la cantidad de productos'; end if;
   for row_line in select * from jsonb_to_recordset(p_data->'items') as x(sku text,name text,qty numeric,price numeric,width numeric,height numeric) loop
     name_text:=trim(coalesce(row_line.name,''));
     if length(name_text) not between 1 and 140 or row_line.qty is null or row_line.qty<>trunc(row_line.qty)
        or row_line.qty not between 1 and 9999 or row_line.price is null or row_line.price<>trunc(row_line.price)
        or row_line.price not between 1 and 999999999 then
       raise invalid_parameter_value using message='Revisa producto, cantidad y precio';
     end if;
     qty_int:=row_line.qty::int;
     cents:=row_line.price::int;
     base_cents:=mp_staff.test_price(row_line.sku,qty_int,row_line.width,row_line.height);
     if row_line.sku='lona' and base_cents is null then raise invalid_parameter_value using message='Medidas de lona inválidas'; end if;
     if staff_role='mostrador' and (base_cents is null or cents<>base_cents) then raise insufficient_privilege using message='No puedes ajustar precios'; end if;
     subtotal:=subtotal+qty_int::bigint*cents;
     items:=items||jsonb_build_array(jsonb_build_object('sku',coalesce(row_line.sku,''),'qty',qty_int,'price',cents,'name',name_text,
       'width',row_line.width,'height',row_line.height));
   end loop;
   if subtotal>999999999 then raise invalid_parameter_value using message='Importe fuera de rango'; end if;
   body:=jsonb_build_object('folio',f,'client',trim(p_data->>'client'),'phone',trim(coalesce(p_data->>'phone','')),
     'items',items,'total',subtotal,'deposit',0,'final',0,'date',coalesce(requested_date::text,''),'point',point_text,'note',note_text,
     'created',today::text,'delivered','','deliveredWithBalance',false,'status','Pendiente');
   insert into mp_staff.test_order(folio,payload,created_by) values(f,body,actor) returning * into o;
   return o.payload||jsonb_build_object('revision',o.rev);
 end if;
 select * into o from mp_staff.test_order where folio=f for update;
 if not found then raise no_data_found using message='Pedido no encontrado'; end if;
 if o.rev is distinct from p_expected then raise serialization_failure using message='El pedido cambió; abre la versión actual'; end if;
 body:=o.payload;
 status_text:=body->>'status';
 paid_a:=(body->>'deposit')::bigint; paid_f:=(body->>'final')::bigint;
 money_due:=(body->>'total')::bigint-paid_a-paid_f;
 case p_action
 when 'schedule' then
   if staff_role not in ('owner','encargado','mostrador') then raise insufficient_privilege using message='Tu rol no puede agendar entregas'; end if;
   if status_text='Entregado' then raise invalid_parameter_value using message='El pedido ya fue entregado'; end if;
   body:=body||jsonb_build_object('date',coalesce(requested_date::text,''),'point',point_text,'note',note_text);
 when 'status' then
   if status_text='Entregado' or p_data->>'status' is null or p_data->>'status' not in ('Pendiente','En producción','Listo','Entregado') then
     raise invalid_parameter_value using message='Estado inválido';
   end if;
   if p_data->>'status'='Entregado' then
     if staff_role='produccion' then raise insufficient_privilege using message='Tu rol no confirma entregas'; end if;
     if p_data->'confirmDelivery' is distinct from 'true'::jsonb then raise invalid_parameter_value using message='Confirma la entrega y el saldo'; end if;
     body:=body||jsonb_build_object('delivered',today::text,'deliveredWithBalance',money_due>0);
   end if;
   body:=body||jsonb_build_object('status',p_data->>'status');
 when 'deposit','final' then
   if staff_role not in ('owner','encargado') then raise insufficient_privilege using message='Tu rol no registra pagos'; end if;
   if jsonb_typeof(p_data->'amount') is distinct from 'number' or p_data->>'amount' !~ '^[0-9]{1,9}$' then raise invalid_parameter_value using message='Importe inválido'; end if;
   cents:=(p_data->>'amount')::int;
   if cents<1 or cents>money_due or (p_action='deposit' and (paid_a>0 or paid_f>0))
     or (p_action='final' and (paid_f>0 or cents<>money_due)) then raise invalid_parameter_value using message='Revisa el saldo y si hay un pago previo'; end if;
   body:=body||jsonb_build_object(p_action,cents,p_action||'Date',today::text,p_action||'By',staff_role);
 else raise invalid_parameter_value using message='Acción inválida';
 end case;
 update mp_staff.test_order set payload=body,rev=rev+1,updated_at=clock_timestamp() where folio=f returning * into o;
 return o.payload||jsonb_build_object('revision',o.rev);
end;
$$;

revoke all on function mp_staff.test_price(text,int,numeric,numeric),mp_staff.order_list(),mp_staff.order_write(text,text,bigint,jsonb) from public, anon, authenticated;
grant execute on function mp_staff.order_list(),mp_staff.order_write(text,text,bigint,jsonb) to authenticated;
create function public.mp_test_orders() returns jsonb language sql stable security invoker set search_path='' as $$
 select mp_staff.order_list();
$$;
create function public.mp_test_order_write(p_action text,p_folio text,p_expected bigint,p_data jsonb)
returns jsonb language sql security invoker set search_path='' as $$
 select mp_staff.order_write(p_action,p_folio,p_expected,p_data);
$$;
revoke all on function public.mp_test_orders(),public.mp_test_order_write(text,text,bigint,jsonb) from public, anon, authenticated;
grant execute on function public.mp_test_orders(),public.mp_test_order_write(text,text,bigint,jsonb) to authenticated;
commit;
