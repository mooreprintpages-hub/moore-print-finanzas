create index mp2_orders_business_request_idx on public.mp2_orders(business_id,request_id);
create index mp2_orders_delivered_history_idx on public.mp2_orders(business_id,created_at desc,request_id desc) where stage='delivered';
create index mp2_payments_order_page_idx on public.mp2_payments(order_id,id) include(amount_cents);
