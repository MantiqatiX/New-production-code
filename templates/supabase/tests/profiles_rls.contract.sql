\set ON_ERROR_STOP on

insert into auth.users (id) values
  ('10000000-0000-4000-8000-000000000001'),
  ('10000000-0000-4000-8000-000000000002'),
  ('10000000-0000-4000-8000-000000000003');

insert into public.profiles (id, display_name) values
  ('10000000-0000-4000-8000-000000000001', 'Alice'),
  ('10000000-0000-4000-8000-000000000002', 'Bob');

-- Authenticated user 1 can read and update only their own profile.
set role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-4000-8000-000000000001', false);

do $$
declare
  visible_count integer;
begin
  select count(*) into visible_count from public.profiles;
  if visible_count <> 1 then
    raise exception 'Expected one visible profile for authenticated user 1, got %', visible_count;
  end if;

  if not exists (
    select 1 from public.profiles
    where id = '10000000-0000-4000-8000-000000000001'
      and display_name = 'Alice'
  ) then
    raise exception 'Authenticated user 1 cannot read their own profile';
  end if;

  if exists (
    select 1 from public.profiles
    where id = '10000000-0000-4000-8000-000000000002'
  ) then
    raise exception 'Authenticated user 1 can read user 2 profile';
  end if;
end
$$;

update public.profiles
set display_name = 'Alice Updated'
where id = '10000000-0000-4000-8000-000000000001';

-- A user cannot create a profile for another auth.users identity.
do $$
begin
  begin
    insert into public.profiles (id, display_name)
    values ('10000000-0000-4000-8000-000000000003', 'Mallory');
    raise exception 'RLS unexpectedly allowed cross-user profile insertion';
  exception
    when insufficient_privilege then
      null;
  end;
end
$$;

-- Updating another user's row must affect zero rows, not mutate the record.
update public.profiles
set display_name = 'Tampered'
where id = '10000000-0000-4000-8000-000000000002';

-- DELETE is intentionally not granted to authenticated users.
do $$
begin
  begin
    delete from public.profiles
    where id = '10000000-0000-4000-8000-000000000001';
    raise exception 'Authenticated user unexpectedly has DELETE permission';
  exception
    when insufficient_privilege then
      null;
  end;
end
$$;

reset role;

-- Verify the persisted state as the database owner.
do $$
begin
  if not exists (
    select 1 from public.profiles
    where id = '10000000-0000-4000-8000-000000000001'
      and display_name = 'Alice Updated'
  ) then
    raise exception 'Owner update did not persist';
  end if;

  if not exists (
    select 1 from public.profiles
    where id = '10000000-0000-4000-8000-000000000002'
      and display_name = 'Bob'
  ) then
    raise exception 'Cross-user update changed user 2 profile';
  end if;

  if exists (
    select 1 from public.profiles
    where id = '10000000-0000-4000-8000-000000000003'
  ) then
    raise exception 'Cross-user insert created an unauthorized profile';
  end if;
end
$$;

-- Anonymous role must not have table access.
set role anon;
do $$
begin
  begin
    perform 1 from public.profiles;
    raise exception 'Anonymous role unexpectedly has SELECT permission';
  exception
    when insufficient_privilege then
      null;
  end;
end
$$;
reset role;
