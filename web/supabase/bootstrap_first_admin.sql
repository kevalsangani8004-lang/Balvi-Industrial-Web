YªçŠx-®éÜj×¢ëiºÚ+Š§j[h‘éÜ¢éíã®S¢Ö¥¢ëiºÙbë5-- Run once, after the first BALVI owner account exists in Supabase Auth and
-- after applying both migrations in this folder. Never paste passwords here.
begin;
do $bootstrap$
declare
  target_user_id uuid;
  target_email text := lower('replace-with-owner-email@example.com');
  company uuid := '8f8e6a70-2a3e-4f01-8a4a-3b1623c0b001';
  admin_role uuid;
begin
  if target_emÛ^m¢G§²ÚîÆ­yÒerships where company_id=company) then
    raise exception 'A BALVI membership already exists; refusing to repeat first-admin bootstrap.';
  end if;
  insert into public.company_memberships(company_id,user_id,role_id,display_name,email,status)
  values(company,target_user_id,admin_role,'BALVI Administrator',coalesce(target_email,''),'active');
end;
$bootstrap$;
commit;
