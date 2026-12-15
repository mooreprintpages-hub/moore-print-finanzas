-- Run only in a test database with one provisioned owner. Never commits.
begin;
do $$
declare b uuid:=gen_random_uuid(); employee_business uuid:=gen_random_uuid(); owner_id uuid;
begin
  select user_id into strict owner_id from public.mp2_memberships m
    join public.mp2_businesses x on x.id=m.business_id where m.role='owner' and x.code='moore-print' limit 1;
  insert into public.mp2_businesses values(b,b::text,'QA'),(employee_business,employee_business::text,'QA staff');
  insert into public.mp2_memberships values(b,owner_id,'owner'),(employee_business,owner_id,'employee');
  insert into public.mp2_catalog(business_id,product_id,name,category) values (b,'libre','QA','QA');
  insert into public.mp2_variants(business_id,product_id,variant_id,label,pricing_mode,round_cents)
    values (b,'libre','standard','QA','manual',1);
  perform set_config('qa.bid',b::text,true);
  perform set_config('qa.staff',employee_business::text,true);
  perform set_config('request.jwt.claim.sub',owner_id::text,true);
  assert not has_table_privilege('anon','public.mp2_current_offers','select');
  assert not has_function_privilege('anon','public.mp2_brief(uuid,date)','execute');
end $$;
set local role authenticated;
do $$
declare b uuid:=current_setting('qa.bid')::uuid; emp uuid:=current_setting('qa.staff')::uuid;
  vendor uuid; item uuid; lot uuid; due uuid; balance bigint; report jsonb; job uuid; proposal uuid; approved uuid; another uuid:=gen_random_uuid(); ref uuid:=gen_random_uuid();
  today date:=(now() at time zone 'America/Mexico_City')::date;
begin
  insert into public.mp2_suppliers(business_id,name) values(b,'QA') returning id into vendor;
  insert into public.mp2_offers(business_id,supplier_id,request_key,product,basis,rate_cents,freight_cents,transit_cents,lead_days,waste,available)
    values(b,vendor,gen_random_uuid(),'lonas','area',4500,0,0,1,0,true),(b,vendor,gen_random_uuid(),'lonas','area',4700,0,0,1,0,true);
  assert (select count(*)=1 and max(previous_cents)=4500 from public.mp2_current_offers where business_id=b);
  insert into public.mp2_materials(business_id,name,unit,reorder_at) values(b,'QA','piece',2) returning id into item;
  insert into public.mp2_purchases(business_id,supplier_id,material_id,request_key,quantity,cost_cents,method)
    values(b,vendor,item,gen_random_uuid(),3,10000,'cash') returning id into lot;
  insert into public.mp2_material_usage(business_id,purchase_id,request_key,quantity,kind)
    values(b,lot,gen_random_uuid(),1,'waste');
  insert into public.mp2_payables(business_id,supplier_id,request_key,description,amount_cents,due_date)
    values(b,vendor,gen_random_uuid(),'servicio',2000,today) returning id into due;
  report:=public.mp2_brief(b,today);
  assert report->>'low'='1' and report->>'payable'='2000' and report->>'increases'='1';
  begin
    insert into public.mp2_expenses(business_id,request_key,category,description,amount_cents,method,payable_id)
      values(b,gen_random_uuid(),'services','QA',1999,'cash',due);
    raise exception 'wrong amount accepted';
  exception when raise_exception then if sqlerrm='wrong amount accepted' then raise;end if; end;
  insert into public.mp2_expenses(business_id,request_key,category,description,amount_cents,method,payable_id)
    values(b,gen_random_uuid(),'services','QA',2000,'cash',due),(b,gen_random_uuid(),'personal','QA',500,'transfer',null);
  begin
    insert into public.mp2_expenses(business_id,request_key,category,description,amount_cents,method,payable_id)
      values(b,gen_random_uuid(),'services','QA',2000,'cash',due);
    raise exception 'duplicate payment accepted';
  exception when unique_violation then null; end;
  insert into public.mp2_counts(business_id,request_key,opening_cents,counted_cents)
    values(b,gen_random_uuid(),15000,2999) returning expected_cents into balance;
  assert balance=3000;
  report:=public.mp2_brief(b,today);
  assert report->>'payable'='0' and report#>>'{today,personal}'='500' and report#>>'{today,variable}'='2000'
    and report#>>'{today,waste}'='3333' and report#>>'{today,bought}'='10000';
  select order_id into job from public.mp2_new_internal_order(b,ref,'libre','standard',null,null,1,'QA',null,30000,null,'QA',null,today,10000,'transfer');
  assert job=(select order_id from public.mp2_new_internal_order(b,ref,'libre','standard',null,null,1,'QA',null,30000,null,'QA',null,today,10000,'transfer'));
  report:=public.mp2_period(b,today,today+1);
  assert report->>'sales'='0' and report->>'received'='10000' and report->>'orders'='30000';
  insert into public.mp2_material_usage(business_id,purchase_id,request_key,quantity,kind,order_id)
    values(b,lot,gen_random_uuid(),2,'order',job);
  insert into public.mp2_expenses(business_id,request_key,category,description,amount_cents,method,order_id)
    values(b,gen_random_uuid(),'labor','QA',500,'cash',job);
  update public.mp2_orders set stage='approved' where request_id=job;
  update public.mp2_orders set stage='production' where request_id=job;
  update public.mp2_orders set stage='ready' where request_id=job;
  update public.mp2_orders set stage='delivered' where request_id=job;
  report:=public.mp2_period(b,today,today+1);
  assert report->>'sales'='30000' and report->>'costs'='7167' and report->>'direct_paid'='500'
    and report->>'received'='10000' and report->>'missing'='0';
  insert into public.mp2_targets(business_id,request_key,starts,until_date,sales_cents,savings_cents,reserved_cents)
    values(b,gen_random_uuid(),today,today+1,50000,5000,1000);
  insert into public.mp2_estimates(business_id,request_key,offer_id,description,quantity,cost_cents,sale_cents,choice,breakdown)
    select b,gen_random_uuid(),id,'Dos lonas',2,17000,30000,'recommended','{}'::jsonb
    from public.mp2_current_offers where business_id=b returning id into proposal;
  select order_id into approved from public.mp2_order_from_estimate(b,another,proposal,'libre','standard',
    null,null,2,'Dos lonas',null,30000,null,'QA',null,today,5000,'cash','0012');
  assert approved=(select order_id from public.mp2_order_from_estimate(b,another,proposal,'libre','standard',
    null,null,2,'Dos lonas',null,30000,null,'QA',null,today,5000,'cash','0012'));
  begin
    perform public.mp2_order_from_estimate(b,gen_random_uuid(),proposal,'libre','standard',
      null,null,2,'Dos lonas',null,30000,null,'QA',null,today,5000,'cash');
    raise exception 'duplicate conversion accepted';
  exception when raise_exception then if sqlerrm <> 'Propuesta ya convertida' then raise; end if; end;
  assert (select count(*)=2 from public.mp2_orders where business_id=b);
  assert (select product_id='lonas' and estimated_cents=17000 from public.mp2_cost_review where request_id=approved);
  update public.mp2_orders set stage='approved' where request_id=approved;
  update public.mp2_orders set stage='production' where request_id=approved;
  update public.mp2_orders set stage='ready' where request_id=approved;
  update public.mp2_orders set stage='delivered' where request_id=approved;
  report:=public.mp2_period(b,today,today+1);
  assert report->>'received'='15000' and report->>'costs'='7167' and report->>'missing'='1'
    and report#>>'{target,sales}'='50000' and report->'products' @> '[{"product_id":"lonas","costs":0}]'::jsonb;
  assert (select sum(jobs)=2 and sum(amount)=60000 from public.mp2_demand(b,extract(year from today)::integer));
  assert public.mp2_brief(emp,today) is null;
  begin
    insert into public.mp2_counts(business_id,request_key,opening_cents,counted_cents)
      values(emp,gen_random_uuid(),0,0);
    raise exception 'employee write accepted';
  exception when insufficient_privilege then null;end;
  perform set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
  assert public.mp2_period(b,today,today+1) is null;
  assert not exists(select from public.mp2_offers where business_id=b);
end $$;
select 'PASS' as owner_employee_outsider;
rollback;
