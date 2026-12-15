create function public.mp2_dashboard_summary(p_business uuid,p_today date)
returns table(balance_cents text,active bigint,design bigint,approved bigint,production bigint,ready bigint,blocked bigint,due_today bigint,overdue bigint)
language sql stable security invoker set search_path='' as $$
 select (coalesce(sum(o.total_cents),0) - coalesce((select sum(p.amount_cents) from public.mp2_payments p join public.mp2_orders x on x.request_id=p.order_id where x.business_id=p_business),0))::text,
 count(*) filter(where o.stage<>'delivered'), count(*) filter(where o.stage='design'), count(*) filter(where o.stage='approved'), count(*) filter(where o.stage='production'), count(*) filter(where o.stage='ready'), count(*) filter(where o.stage<>'delivered' and o.blocked_reason is not null), count(*) filter(where o.stage<>'delivered' and o.due_date=p_today), count(*) filter(where o.stage<>'delivered' and o.due_date<p_today)
 from public.mp2_orders o where o.business_id=p_business
 having exists(select 1 from public.mp2_memberships m where m.business_id=p_business and m.user_id=(select auth.uid()) and m.role in ('owner','employee'));
$$;
revoke all on function public.mp2_dashboard_summary(uuid,date) from public,anon,authenticated;
grant execute on function public.mp2_dashboard_summary(uuid,date) to authenticated;
create index mp2_orders_open_due_idx on public.mp2_orders(business_id,due_date,request_id) where stage<>'delivered';
