begin;

create table if not exists public.production_master_locations (
  company_id uuid not null references public.companies(id) on delete cascade,
  id text not null default gen_random_uuid()::text,
  name text not null,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id),
  primary key (company_id, id),
  unique (company_id, name)
);

create table if not exists public.production_master_entries (
  company_id uuid not null references public.companies(id) on delete cascade,
  id text not null default gen_random_uuid()::text,
  idempotency_key text not null,
  material_id text not null,
  batch_id text not null,
  process_name text not null,
  process_location text not null,
  entry_type text not null default 'Dispatched' check (entry_type in ('Dispatched', 'Returned')),
  pieces numeric(18,6) not null check (pieces > 0),
  process_date date not null,
  challan_no text not null default '',
  bill_no text not null default '',
  remarks text not null default '',
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id),
  primary key (company_id, id),
  unique (company_id, idempotency_key),
  foreign key (company_id, material_id) references public.materials(company_id, id)
);

alter table public.production_master_entries
  add column if not exists entry_type text not null default 'Dispatched';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'production_master_entries_entry_type_check'
  ) then
    alter table public.production_master_entries
      add constraint production_master_entries_entry_type_check
      check (entry_type in ('Dispatched', 'Returned'));
  end if;
end $$;

alter table public.production_master_locations enable row level security;
alter table public.production_master_entries enable row level security;

drop policy if exists production_master_locations_read on public.production_master_locations;
create policy production_master_locations_read on public.production_master_locations
  for select to authenticated
  using (private.is_active_member(company_id));

drop policy if exists production_master_entries_read on public.production_master_entries;
create policy production_master_entries_read on public.production_master_entries
  for select to authenticated
  using (private.is_active_member(company_id));

revoke all on table public.production_master_locations, public.production_master_entries from anon, authenticated;
grant select on table public.production_master_locations, public.production_master_entries to authenticated;

insert into public.production_master_locations (company_id, name)
select c.id, v.name
from public.companies c
cross join (values ('Unit 3'), ('Arrow Industries'), ('Balaji engineering')) as v(name)
on conflict (company_id, name) do nothing;

create or replace function public.balvi_save_production_location(
  p_company_id uuid,
  p_name text
) returns text language plpgsql security definer set search_path=''
as $$
declare
  v_user uuid;
  v_name text;
  v_id text;
begin
  v_user := private.require_permission(p_company_id, 'production.create');
  v_name := trim(coalesce(p_name, ''));
  if v_name = '' then
    raise exception 'Location name is required';
  end if;
  select id into v_id
  from public.production_master_locations
  where company_id = p_company_id and lower(name) = lower(v_name)
  limit 1;
  if v_id is not null then
    return v_id;
  end if;
  insert into public.production_master_locations(company_id, name, created_by)
  values(p_company_id, v_name, v_user)
  returning id into v_id;
  return v_id;
end;
$$;

drop function if exists public.balvi_post_production_master(uuid, text, text, text, text, numeric, date, text, text, text);

create or replace function public.balvi_post_production_master(
  p_company_id uuid,
  p_idempotency_key text,
  p_material_id text,
  p_process_name text,
  p_process_location text,
  p_entry_type text,
  p_pieces numeric,
  p_process_date date,
  p_challan_no text,
  p_bill_no text,
  p_remarks text
) returns text language plpgsql security definer set search_path=''
as $$
declare
  v_user uuid;
  v_material public.materials%rowtype;
  v_id text;
  v_entry_type text;
  v_pending numeric;
begin
  v_user := private.require_permission(p_company_id, 'production.create');
  if nullif(trim(coalesce(p_idempotency_key, '')), '') is null then
    raise exception 'A transaction key is required';
  end if;
  select id into v_id
  from public.production_master_entries
  where company_id = p_company_id and idempotency_key = p_idempotency_key;
  if v_id is not null then
    return v_id;
  end if;
  select * into v_material
  from public.materials
  where company_id = p_company_id and id = p_material_id and active for update;
  if not found then
    raise exception 'Active material batch not found';
  end if;
  v_entry_type := coalesce(nullif(trim(p_entry_type), ''), 'Dispatched');
  if v_entry_type not in ('Dispatched', 'Returned') then
    raise exception 'Entry type must be Dispatched or Returned';
  end if;
  if nullif(trim(coalesce(p_process_name, '')), '') is null then
    raise exception 'Select a process';
  end if;
  if nullif(trim(coalesce(p_process_location, '')), '') is null then
    raise exception 'Select a process location';
  end if;
  if coalesce(p_pieces, 0) <= 0 then
    raise exception 'Pieces for process must be greater than zero';
  end if;

  if v_entry_type = 'Returned' then
    select coalesce(sum(case when entry_type = 'Dispatched' then pieces else -pieces end), 0)
    into v_pending
    from public.production_master_entries
    where company_id = p_company_id
      and material_id = p_material_id
      and process_name = trim(p_process_name)
      and process_location = trim(p_process_location);
    if p_pieces > v_pending then
      raise exception 'Return pieces (%) exceed pending dispatched balance (%) for % at %', p_pieces, v_pending, trim(p_process_name), trim(p_process_location);
    end if;
  end if;

  insert into public.production_master_entries(
    company_id, idempotency_key, material_id, batch_id,
    process_name, process_location, entry_type, pieces, process_date,
    challan_no, bill_no, remarks, created_by
  )
  values(
    p_company_id, p_idempotency_key, p_material_id, v_material.code,
    trim(p_process_name), trim(p_process_location), v_entry_type, p_pieces, coalesce(p_process_date, current_date),
    coalesce(trim(p_challan_no), ''), coalesce(trim(p_bill_no), ''), coalesce(trim(p_remarks), ''), v_user
  )
  returning id into v_id;
  return v_id;
end;
$$;

revoke all on function public.balvi_save_production_location(uuid, text) from public, anon;
revoke all on function public.balvi_post_production_master(uuid, text, text, text, text, text, numeric, date, text, text, text) from public, anon;

grant execute on function public.balvi_save_production_location(uuid, text) to authenticated;
grant execute on function public.balvi_post_production_master(uuid, text, text, text, text, text, numeric, date, text, text, text) to authenticated;

notify pgrst, 'reload schema';

commit;
