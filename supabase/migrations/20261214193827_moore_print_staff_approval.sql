-- Draft: deploy to staging first. Never auto-approve an existing account.
begin;
create schema mp_staff;
revoke all on schema mp_staff from public, anon, authenticated;
grant usage on schema mp_staff to authenticated;

create table mp_staff.member (
  user_id uuid primary key references auth.users(id) on delete cascade,
  state text not null default 'pending' check (state in ('pending','active','suspended')),
  role text,
  updated_at timestamptz not null default now(),
  check ((state='active' and role is not null and role in ('owner','produccion','mostrador','encargado'))
     or (state in ('pending','suspended') and role is null))
);
create unique index mp_staff_one_owner on mp_staff.member((role)) where role='owner';
create table mp_staff.audit (
  id bigint generated always as identity primary key,
  actor uuid not null,
  subject uuid not null,
  old_state text not null,
  old_role text,
  new_state text not null,
  new_role text,
  changed_at timestamptz not null default now()
);
alter table mp_staff.member enable row level security;
alter table mp_staff.audit enable row level security;
revoke all on all tables in schema mp_staff from public, anon, authenticated;
revoke all on all sequences in schema mp_staff from public, anon, authenticated;

create function mp_staff.register_pending() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.email is not null and length(trim(new.email)) > 0 then
    insert into mp_staff.member(user_id) values(new.id);
  end if;
  return new;
end;
$$;
revoke all on function mp_staff.register_pending() from public, anon, authenticated;
create trigger mp_staff_register_pending after insert on auth.users
for each row execute function mp_staff.register_pending();

create function mp_staff.my_role() returns text
language sql stable security definer set search_path='' as $$
  select m.role from mp_staff.member m where m.user_id=(select auth.uid()) and m.state='active';
$$;
create function mp_staff.my_membership() returns table(state text, role text)
language sql stable security definer set search_path='' as $$
  select m.state,m.role from mp_staff.member m where m.user_id=(select auth.uid());
$$;
create function mp_staff.list_team()
returns table(user_id uuid,email text,state text,role text,updated_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
begin
  if mp_staff.my_role() is distinct from 'owner' then
    raise insufficient_privilege using message='Owner access required';
  end if;
  return query select m.user_id,u.email::text,m.state,m.role,m.updated_at
  from mp_staff.member m join auth.users u on u.id=m.user_id
  where m.role is distinct from 'owner'
  order by (m.state='pending') desc,m.updated_at desc,m.user_id;
end;
$$;
create function mp_staff.set_access(p_user_id uuid,p_role text,p_expected_at timestamptz)
returns void language plpgsql security definer set search_path='' as $$
declare current_member mp_staff.member%rowtype;
declare actor uuid := auth.uid();
declare next_state text := case when p_role is null then 'suspended' else 'active' end;
begin
  if mp_staff.my_role() is distinct from 'owner' then
    raise insufficient_privilege using message='Owner access required';
  end if;
  if p_user_id is null or p_user_id=actor or
     (p_role is not null and p_role not in ('produccion','mostrador','encargado')) then
    raise invalid_parameter_value using message='Invalid employee role or target';
  end if;
  select * into current_member from mp_staff.member where user_id=p_user_id for update;
  if not found or current_member.role='owner' then
    raise no_data_found using message='Employee not found';
  end if;
  if p_expected_at is distinct from current_member.updated_at then
    raise serialization_failure using message='Refresh the current access first';
  end if;
  if current_member.state=next_state and current_member.role is not distinct from p_role then return; end if;
  update mp_staff.member set state=next_state,role=p_role,updated_at=clock_timestamp() where user_id=p_user_id;
  insert into mp_staff.audit(actor,subject,old_state,old_role,new_state,new_role)
  values(actor,p_user_id,current_member.state,current_member.role,next_state,p_role);
end;
$$;
revoke all on all functions in schema mp_staff from public, anon, authenticated;
grant execute on function mp_staff.my_role(),mp_staff.my_membership(),mp_staff.list_team(),mp_staff.set_access(uuid,text,timestamptz) to authenticated;

-- Security-invoker Data API wrappers. Definer code is only in the unexposed schema.
create function public.mp_admin_my_access() returns table(state text,role text)
language sql stable security invoker set search_path='' as $$
  select * from mp_staff.my_membership();
$$;
create function public.mp_admin_team()
returns table(user_id uuid,email text,state text,role text,updated_at timestamptz)
language sql stable security invoker set search_path='' as $$
  select * from mp_staff.list_team();
$$;
create function public.mp_admin_set_access(p_user_id uuid,p_role text,p_expected_at timestamptz)
returns void language sql security invoker set search_path='' as $$
  select mp_staff.set_access(p_user_id,p_role,p_expected_at);
$$;
revoke all on function public.mp_admin_my_access(),public.mp_admin_team(),public.mp_admin_set_access(uuid,text,timestamptz) from public, anon, authenticated;
grant execute on function public.mp_admin_my_access(),public.mp_admin_team(),public.mp_admin_set_access(uuid,text,timestamptz) to authenticated;
commit;
