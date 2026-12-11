-- Run once, after the first BALVI owner account exists in Supabase Auth and
-- after applying both migrations in this folder. Never paste passwords here.
begin;
do $bootstrap$
declare
  target_user_id uuid;
  target_email text := lower('replace-with-owner-email@example.com');
  company uuid := '8f8e6a70-2a3e-4f01-8a4a-3b1623c0b001';
  admin_role uuid;
begin
  if target_email='replace-with-owner-email@example.com' then
    raise exception 'Edit target_email in this script to the BALVI owner Auth email before running it.';
  end if;
  select id,email into target_user_id,target_email from auth.users where lower(email)=target_email;
  if target_user_id is null then raise exception 'No Supabase Auth user matches the owner email'; end if;
  select id into admin_role from public.company_roles where company_id=company and role_key='admin';
  if admin_role is null then raise exception 'Apply the BALVI schema migration before bootstrapping the administrator.'; end if;
  if exists(select 1 from public.company_memberships where company_id=company) then
    raise exception 'A BALVI membership already exists; refusing to repeat first-admin bootstrap.';
  end if;
  insert into public.company_memberships(company_id,user_id,role_id,display_name,email,status)
  values(company,target_user_id,admin_role,'BALVI Administrator',coalesce(target_email,''),'active');
end;
$bootstrap$;
commit;
