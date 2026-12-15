insert into public.mp2_catalog(business_id,product_id,name,category)
select id,'libre','Pedido libre','Otros' from public.mp2_businesses on conflict do nothing;
insert into public.mp2_variants(business_id,product_id,variant_id,label,pricing_mode)
select business_id,product_id,'standard','Precio acordado','manual' from public.mp2_catalog where product_id='libre' on conflict do nothing;
alter table public.mp2_requests add constraint mp2_free_order_description check(product_id<>'libre' or char_length(trim(coalesce(notes,''))) between 1 and 500);
create or replace view public.mp2_order_summary with(security_invoker=true) as select o.request_id,o.business_id,o.client_id,c.name as client_name,r.folio,r.product_id,r.quantity,o.total_cents,o.due_date,o.stage,o.created_at,coalesce(p.paid_cents,0)::bigint as paid_cents,(o.total_cents-coalesce(p.paid_cents,0))::bigint as balance_cents,r.notes as description,r.variant_id,r.width_mm,r.height_mm
from public.mp2_orders o join public.mp2_requests r on r.id=o.request_id join public.mp2_clients c on c.id=o.client_id and c.business_id=o.business_id left join lateral(select sum(amount_cents) as paid_cents from public.mp2_payments where order_id=o.request_id)p on true;
