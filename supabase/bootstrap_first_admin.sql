-- Run once in the Supabase SQL Editor after creating the first Auth user
-- through Authentication > Users. This staging project has public signups
-- disabled. The script only proceeds when exactly one Auth user exists, so
-- no email or password needs to be copied into SQL or chat.
begin;

do $bootstrap$
declare
  target_user_id uuid;
  auth_user_count integer;
  company uuid := '8f8e6a70-2a3e-4f01-8a4a-3b1623c0b001';
  admin_role uuid;
begin
  select count(*) into auth_user_count from auth.users;

  if auth_user_count <> 1 then
    raise exception 'First-admin bootstrap requires exactly one Auth user. Create only the BALVI owner account first.';
  end if;

  select id into target_user_id from auth.users limit 1;

  select id into admin_role from public.company_roles
  where company_id = company and role_key = 'admin';

  if admin_role is null then
    raise exception 'Apply the BALVI ERP schema migration before bootstrapping the administrator.';
  end if;

  if exists (select 1 from public.company_memberships where company_id = company) then
    raise exception 'A BALVI company membership already exists; refusing to run first-admin bootstrap again.';
  end if;

  insert into public.company_memberships(company_id,user_id,role_id,display_name,status)
  values (company,target_user_id,admin_role,'BALVI Administrator','active');
end;
$bootstrap$;

commit;
