begin;

alter table public.company_memberships add column if not exists email text not null default '';
alter table public.material_transactions add column if not exists reverses_transaction_id text;
alter table public.dispatch_entries add column if not exists reversed_at timestamptz;
create table if not exists public.parties(
  company_id uuid not null references public.companies(id) on delete cascade,
  id text not null default gen_random_uuid()::text,
  name text not null,
  kind text not null check(kind in ('Customer','Supplier','Both')),
  phone text not null default '',
  email text not null default '',
  address text not null default '',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users(id),
  updated_by uuid references auth.users(id),
  primary key(company_id,id),
  unique(company_id,name)
);
create unique index if not exists company_memberships_company_email_unique
  on public.company_memberships(company_id,lower(email)) where email<>'';
create unique index if not exists material_transactions_one_reversal
  on public.material_transactions(company_id,reverses_transaction_id) where reverses_transaction_id is not null;
create unique index if not exists finished_transactions_one_reversal
  on public.finished_stock_transactions(company_id,reverses_transaction_id) where reverses_transaction_id is not null;
do $$ begin
  if not exists(select 1 from pg_constraint where conname='material_transactions_reverses_fk' and conrelid='public.material_transactions'::regclass) then
    alter table public.material_transactions add constraint material_transactions_reverses_fk
      foreign key(company_id,reverses_transaction_id) references public.material_transactions(company_id,id);
  end if;
end $$;

-- Enable scoped live notifications for signed-in company clients.
do $$
declare v_table text;
begin
  if exists(select 1 from pg_publication where pubname='supabase_realtime') then
    foreach v_table in array array['materials','material_transactions','parties','instruments','calibration_records','finished_products','production_entries','dispatch_entries','finished_stock_transactions','company_memberships','role_permissions','erp_settings'] loop
      if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename=v_table) then
        execute format('alter publication supabase_realtime add table public.%I',v_table);
      end if;
    end loop;
  end if;
end;
$$;

-- Web-specific write API. Browser users get no direct table writes: every
-- stock-changing RPC checks company permission and commits one atomic unit.
insert into public.permission_catalog(permission_key,module_key,action_key,description) values
  ('calibrations.update','calibration','update_records','Correct a calibration record'),
  ('parties.read','parties','read','View customer and supplier master records'),
  ('parties.create','parties','create','Add customer and supplier records'),
  ('parties.update','parties','update','Edit customer and supplier records'),
  ('parties.delete','parties','delete','Deactivate customer and supplier records')
on conflict (permission_key) do update set description=excluded.description;

insert into public.role_permissions(company_id,role_id,permission_key,allowed)
select r.company_id,r.id,'calibrations.update',r.role_key in ('admin','manager')
from public.company_roles r
join public.companies c on c.id=r.company_id
where c.legal_name='BALVI INDUSTRIAL CORPORATION'
on conflict (company_id,role_id,permission_key) do nothing;

insert into public.role_permissions(company_id,role_id,permission_key,allowed)
select r.company_id,r.id,p.permission_key,
  case r.role_key when 'admin' then true when 'manager' then p.action_key in ('read','create','update')
    when 'operator' then p.action_key='read' else p.action_key='read' end
from public.company_roles r
join public.companies c on c.id=r.company_id
cross join public.permission_catalog p
where c.legal_name='BALVI INDUSTRIAL CORPORATION' and p.module_key='parties'
on conflict(company_id,role_id,permission_key) do update set allowed=excluded.allowed;

alter table public.parties enable row level security;
drop policy if exists parties_read on public.parties;
create policy parties_read on public.parties for select to authenticated
  using(private.has_permission(company_id,'parties.read'));
revoke all on public.parties from anon,authenticated;
grant select on public.parties to authenticated;

create or replace function private.require_permission(p_company_id uuid,p_permission_key text)
returns uuid language plpgsql stable security definer set search_path=''
as $$
declare v_user uuid := auth.uid();
begin
  if v_user is null or not private.has_permission(p_company_id,p_permission_key) then
    raise exception 'Not authorized for this BALVI ERP action' using errcode='42501';
  end if;
  return v_user;
end;
$$;

create or replace function public.balvi_has_permission(p_company_id uuid,p_permission_key text)
returns boolean language sql stable security definer set search_path=''
as $$ select private.has_permission(p_company_id,p_permission_key); $$;

create or replace function public.balvi_save_party(p_company_id uuid,p_id text,p_name text,p_kind text,p_phone text,p_email text,p_address text)
returns text language plpgsql security definer set search_path=''
as $$
declare v_user uuid; v_id text;
begin
  v_user:=private.require_permission(p_company_id,case when coalesce(p_id,'')='' then 'parties.create' else 'parties.update' end);
  if nullif(trim(p_name),'') is null or p_kind not in ('Customer','Supplier','Both') then raise exception 'Enter a party name and valid party type'; end if;
  if nullif(coalesce(p_id,''),'') is null then
    insert into public.parties(company_id,name,kind,phone,email,address,created_by,updated_by)
    values(p_company_id,trim(p_name),p_kind,coalesce(p_phone,''),lower(coalesce(trim(p_email),'')),coalesce(p_address,''),v_user,v_user)
    returning id into v_id;
  else
    update public.parties set name=trim(p_name),kind=p_kind,phone=coalesce(p_phone,''),email=lower(coalesce(trim(p_email),'')),address=coalesce(p_address,''),updated_at=now(),updated_by=v_user
    where company_id=p_company_id and id=p_id returning id into v_id;
    if v_id is null then raise exception 'Party record not found'; end if;
  end if;
  return v_id;
end;
$$;

create or replace function public.balvi_save_material(
  p_company_id uuid,p_id text,p_code text,p_name text,p_material_type text,p_grade text,
  p_shape text,p_diameter text,p_thickness text,p_width text,p_length text,p_dimensions text,
  p_unit text,p_opening_quantity numeric,p_minimum_quantity numeric,p_ownership text,
  p_owner_party text,p_location text,p_notes text
) returns text language plpgsql security definer set search_path=''
as $$
declare v_user uuid; v_id text;
begin
  v_user := private.require_permission(p_company_id,case when coalesce(p_id,'')='' then 'materials.create' else 'materials.update' end);
  if nullif(trim(p_code),'') is null or nullif(trim(p_name),'') is null or nullif(trim(p_unit),'') is null then
    raise exception 'Code, material name, and unit are required';
  end if;
  if coalesce(p_opening_quantity,0)<0 or coalesce(p_minimum_quantity,0)<0 then raise exception 'Stock values cannot be negative'; end if;
  if coalesce(p_ownership,'Company')='Customer' and nullif(trim(coalesce(p_owner_party,'')),'') is null then raise exception 'Customer-owned material requires an owner'; end if;
  if nullif(coalesce(p_id,''),'') is null then
    insert into public.materials(company_id,code,name,material_type,grade,shape,diameter,thickness,width,length,dimensions,unit,opening_quantity,minimum_quantity,ownership,owner_party,location,notes,created_by,updated_by)
    values(p_company_id,trim(p_code),trim(p_name),coalesce(p_material_type,''),coalesce(p_grade,''),coalesce(p_shape,''),coalesce(p_diameter,''),coalesce(p_thickness,''),coalesce(p_width,''),coalesce(p_length,''),coalesce(p_dimensions,''),trim(p_unit),coalesce(p_opening_quantity,0),coalesce(p_minimum_quantity,0),coalesce(p_ownership,'Company'),coalesce(p_owner_party,''),coalesce(p_location,''),coalesce(p_notes,''),v_user,v_user)
    returning id into v_id;
  else
    perform 1 from public.materials where company_id=p_company_id and id=p_id for update;
    if not found then raise exception 'Material not found'; end if;
    if exists(select 1 from public.material_transactions where company_id=p_company_id and material_id=p_id)
      and exists(select 1 from public.materials where company_id=p_company_id and id=p_id and opening_quantity<>coalesce(p_opening_quantity,0)) then
      raise exception 'Opening balance is locked after movements exist. Use a stock movement to adjust it.';
    end if;
    update public.materials set code=trim(p_code),name=trim(p_name),material_type=coalesce(p_material_type,''),grade=coalesce(p_grade,''),shape=coalesce(p_shape,''),diameter=coalesce(p_diameter,''),thickness=coalesce(p_thickness,''),width=coalesce(p_width,''),length=coalesce(p_length,''),dimensions=coalesce(p_dimensions,''),unit=trim(p_unit),opening_quantity=coalesce(p_opening_quantity,0),minimum_quantity=coalesce(p_minimum_quantity,0),ownership=coalesce(p_ownership,'Company'),owner_party=coalesce(p_owner_party,''),location=coalesce(p_location,''),notes=coalesce(p_notes,''),updated_at=now(),updated_by=v_user
    where company_id=p_company_id and id=p_id returning id into v_id;
    if v_id is null then raise exception 'Material not found'; end if;
  end if;
  return v_id;
end;
$$;

create or replace function public.balvi_post_material_transaction(
  p_company_id uuid,p_idempotency_key text,p_material_id text,p_transaction_date date,
  p_movement text,p_quantity numeric,p_party text,p_reference text,p_location text,p_remarks text
) returns text language plpgsql security definer set search_path=''
as $$
declare v_user uuid; v_material public.materials%rowtype; v_balance numeric; v_id text;
begin
  v_user := private.require_permission(p_company_id,'transactions.create');
  if nullif(trim(coalesce(p_idempotency_key,'')),'') is null then raise exception 'A transaction key is required'; end if;
  select id into v_id from public.material_transactions where company_id=p_company_id and idempotency_key=p_idempotency_key;
  if v_id is not null then return v_id; end if;
  if p_movement not in ('Inward','Outward') or coalesce(p_quantity,0)<=0 then raise exception 'Choose inward or outward and enter a positive quantity'; end if;
  select * into v_material from public.materials where company_id=p_company_id and id=p_material_id and active for update;
  if not found then raise exception 'Active material not found'; end if;
  select v_material.opening_quantity + coalesce(sum(case when movement='Inward' then quantity else -quantity end),0)
  into v_balance from public.material_transactions where company_id=p_company_id and material_id=p_material_id;
  if p_movement='Outward' and p_quantity>v_balance then raise exception 'Insufficient stock. Current balance: %',v_balance; end if;
  insert into public.material_transactions(company_id,idempotency_key,material_id,transaction_date,movement,quantity,party,reference,location,remarks,created_by)
  values(p_company_id,p_idempotency_key,p_material_id,p_transaction_date,p_movement,p_quantity,coalesce(p_party,''),coalesce(p_reference,''),coalesce(p_location,''),coalesce(p_remarks,''),v_user)
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.balvi_save_instrument(
  p_company_id uuid,p_id text,p_code text,p_name text,p_instrument_type text,p_make text,
  p_serial_number text,p_measurement_range text,p_resolution text,p_location text,p_owner text,
  p_interval_months integer,p_agency text,p_certificate text,p_condition text,p_remarks text
) returns text language plpgsql security definer set search_path=''
as $$
declare v_user uuid; v_id text;
begin
  v_user:=private.require_permission(p_company_id,case when coalesce(p_id,'')='' then 'instruments.create' else 'instruments.update' end);
  if nullif(trim(p_code),'') is null or nullif(trim(p_name),'') is null then raise exception 'Instrument code and name are required'; end if;
  if coalesce(p_interval_months,0)<1 or p_interval_months>120 then raise exception 'Calibration interval must be between 1 and 120 months'; end if;
  if nullif(coalesce(p_id,''),'') is null then
    insert into public.instruments(company_id,code,name,instrument_type,make,serial_number,measurement_range,resolution,location,owner,interval_months,agency,certificate,condition,remarks,created_by,updated_by)
    values(p_company_id,trim(p_code),trim(p_name),coalesce(p_instrument_type,''),coalesce(p_make,''),coalesce(p_serial_number,''),coalesce(p_measurement_range,''),coalesce(p_resolution,''),coalesce(p_location,''),coalesce(p_owner,''),p_interval_months,coalesce(p_agency,''),coalesce(p_certificate,''),coalesce(p_condition,''),coalesce(p_remarks,''),v_user,v_user)
    returning id into v_id;
  else
    update public.instruments set code=trim(p_code),name=trim(p_name),instrument_type=coalesce(p_instrument_type,''),make=coalesce(p_make,''),serial_number=coalesce(p_serial_number,''),measurement_range=coalesce(p_measurement_range,''),resolution=coalesce(p_resolution,''),location=coalesce(p_location,''),owner=coalesce(p_owner,''),interval_months=p_interval_months,agency=coalesce(p_agency,''),certificate=coalesce(p_certificate,''),condition=coalesce(p_condition,''),remarks=coalesce(p_remarks,''),updated_at=now(),updated_by=v_user
    where company_id=p_company_id and id=p_id returning id into v_id;
    if v_id is null then raise exception 'Instrument not found'; end if;
  end if;
  update public.calibration_records set due_date=calibration_date+make_interval(months=>p_interval_months)::date
  where company_id=p_company_id and instrument_id=v_id;
  return v_id;
end;
$$;

create or replace function private.set_calibration_due_date()
returns trigger language plpgsql security definer set search_path=''
as $$
declare v_months integer;
begin
  select interval_months into v_months from public.instruments where company_id=new.company_id and id=new.instrument_id;
  if v_months is null then raise exception 'Instrument not found'; end if;
  new.due_date := new.calibration_date + make_interval(months=>v_months)::date;
  return new;
end;
$$;

create or replace function private.sync_instrument_calibration()
returns trigger language plpgsql security definer set search_path=''
as $$
declare v_company uuid; v_instrument text; v_date date; v_due date; v_agency text; v_certificate text;
begin
  v_company:=coalesce(new.company_id,old.company_id); v_instrument:=coalesce(new.instrument_id,old.instrument_id);
  select calibration_date,due_date,agency,certificate into v_date,v_due,v_agency,v_certificate
  from public.calibration_records where company_id=v_company and instrument_id=v_instrument
  order by calibration_date desc,created_at desc,id desc limit 1;
  if found then
    update public.instruments set last_calibration_date=v_date,due_date=v_due,agency=coalesce(v_agency,''),certificate=coalesce(v_certificate,''),updated_at=now()
    where company_id=v_company and id=v_instrument;
  else
    update public.instruments set last_calibration_date=null,due_date=null,updated_at=now()
    where company_id=v_company and id=v_instrument;
  end if;
  if tg_op='DELETE' then return old; else return new; end if;
end;
$$;

drop trigger if exists calibration_due_date_before_write on public.calibration_records;
create trigger calibration_due_date_before_write before insert or update on public.calibration_records
for each row execute function private.set_calibration_due_date();
drop trigger if exists calibration_parent_after_write on public.calibration_records;
create trigger calibration_parent_after_write after insert or update or delete on public.calibration_records
for each row execute function private.sync_instrument_calibration();

create or replace function public.balvi_save_calibration(
  p_company_id uuid,p_id text,p_instrument_id text,p_calibration_date date,p_result text,
  p_agency text,p_certificate text,p_remarks text
) returns text language plpgsql security definer set search_path=''
as $$
declare v_user uuid; v_id text; v_permission text;
begin
  v_permission:=case when coalesce(p_id,'')='' then 'calibrations.create' else 'calibrations.update' end;
  v_user:=private.require_permission(p_company_id,v_permission);
  if nullif(trim(coalesce(p_result,'')),'') is null then raise exception 'Calibration result is required'; end if;
  perform 1 from public.instruments where company_id=p_company_id and id=p_instrument_id and active for update;
  if not found then raise exception 'Active instrument not found'; end if;
  if nullif(coalesce(p_id,''),'') is null then
    insert into public.calibration_records(company_id,instrument_id,calibration_date,result,agency,certificate,remarks,created_by)
    values(p_company_id,p_instrument_id,p_calibration_date,trim(p_result),coalesce(p_agency,''),coalesce(p_certificate,''),coalesce(p_remarks,''),v_user)
    returning id into v_id;
  else
    update public.calibration_records set calibration_date=p_calibration_date,result=trim(p_result),agency=coalesce(p_agency,''),certificate=coalesce(p_certificate,''),remarks=coalesce(p_remarks,'')
    where company_id=p_company_id and id=p_id and instrument_id=p_instrument_id returning id into v_id;
    if v_id is null then raise exception 'Calibration record not found'; end if;
  end if;
  return v_id;
end;
$$;

create or replace function public.balvi_save_finished_product(
  p_company_id uuid,p_id bigint,p_code text,p_name text,p_description text,p_category text,
  p_part_no text,p_revision text,p_material_grade text,p_dimensions text,p_unit text,
  p_weight_per_piece numeric,p_min_stock numeric,p_location text,p_ownership text,p_owner_party text,p_remarks text
) returns bigint language plpgsql security definer set search_path=''
as $$
declare v_user uuid; v_id bigint; v_code text; v_next bigint;
begin
  v_user:=private.require_permission(p_company_id,case when p_id is null then 'finished.create' else 'finished.update' end);
  if nullif(trim(p_name),'') is null or nullif(trim(p_unit),'') is null then raise exception 'Product name and unit are required'; end if;
  if p_ownership not in ('Company','Customer') or (p_ownership='Customer' and nullif(trim(coalesce(p_owner_party,'')),'') is null) then raise exception 'Choose valid ownership and owner'; end if;
  if coalesce(p_min_stock,0)<0 or coalesce(p_weight_per_piece,0)<0 then raise exception 'Weight and minimum stock cannot be negative'; end if;
  if p_id is null then
    perform pg_advisory_xact_lock(hashtext(p_company_id::text));
    select coalesce(max((regexp_replace(code,'^BIC-FP-',''))::bigint),0)+1
    into v_next
    from public.finished_products
    where company_id=p_company_id and code ~ '^BIC-FP-[0-9]+$';
    v_code:='BIC-FP-'||lpad(v_next::text,4,'0');
    while exists(select 1 from public.finished_products where company_id=p_company_id and code=v_code) loop
      v_next:=v_next+1;
      v_code:='BIC-FP-'||lpad(v_next::text,4,'0');
    end loop;
    insert into public.finished_products(company_id,code,name,description,category,part_no,revision,material_grade,dimensions,unit,weight_per_piece,min_stock,location,ownership,owner_party,remarks,created_by,updated_by)
    values(p_company_id,v_code,trim(p_name),coalesce(p_description,''),coalesce(p_category,''),coalesce(p_part_no,''),coalesce(p_revision,''),coalesce(p_material_grade,''),coalesce(p_dimensions,''),trim(p_unit),p_weight_per_piece,coalesce(p_min_stock,0),coalesce(p_location,''),p_ownership,coalesce(p_owner_party,''),coalesce(p_remarks,''),v_user,v_user)
    returning id into v_id;
  else
    perform 1 from public.finished_products where company_id=p_company_id and id=p_id for update;
    if not found then raise exception 'Finished product not found'; end if;
    if exists(select 1 from public.finished_stock_transactions where company_id=p_company_id and product_id=p_id)
      and exists(select 1 from public.finished_products where company_id=p_company_id and id=p_id and (ownership<>p_ownership or owner_party<>coalesce(p_owner_party,''))) then
      raise exception 'Product ownership is locked after stock activity exists.';
    end if;
    update public.finished_products set code=trim(p_code),name=trim(p_name),description=coalesce(p_description,''),category=coalesce(p_category,''),part_no=coalesce(p_part_no,''),revision=coalesce(p_revision,''),material_grade=coalesce(p_material_grade,''),dimensions=coalesce(p_dimensions,''),unit=trim(p_unit),weight_per_piece=p_weight_per_piece,min_stock=coalesce(p_min_stock,0),location=coalesce(p_location,''),ownership=p_ownership,owner_party=coalesce(p_owner_party,''),remarks=coalesce(p_remarks,''),updated_at=now(),updated_by=v_user
    where company_id=p_company_id and id=p_id returning id into v_id;
    if v_id is null then raise exception 'Finished product not found'; end if;
  end if;
  return v_id;
end;
$$;

create or replace function public.balvi_post_finished_inward(
  p_company_id uuid,p_idempotency_key text,p_product_id bigint,p_tx_date date,p_quantity numeric,
  p_ownership text,p_owner_party text,p_party text,p_reference text,p_source text,p_remarks text
) returns bigint language plpgsql security definer set search_path=''
as $$
declare v_user uuid; v_product public.finished_products%rowtype; v_id bigint;
begin
  v_user:=private.require_permission(p_company_id,'finished.create');
  select id into v_id from public.finished_stock_transactions where company_id=p_company_id and idempotency_key=p_idempotency_key;
  if v_id is not null then return v_id; end if;
  if coalesce(p_quantity,0)<=0 then raise exception 'Quantity must be greater than zero'; end if;
  select * into v_product from public.finished_products where company_id=p_company_id and id=p_product_id and active for update;
  if not found then raise exception 'Active product not found'; end if;
  if p_ownership<>v_product.ownership or (p_ownership='Customer' and p_owner_party<>v_product.owner_party) then raise exception 'Stock ownership must match the product owner'; end if;
  insert into public.finished_stock_transactions(company_id,tx_no,tx_date,product_id,tx_type,direction,quantity,unit,ownership,owner_party,party,reference,source,remarks,idempotency_key,created_by)
  values(p_company_id,'FG-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,10)),p_tx_date,p_product_id,'Inward',1,p_quantity,v_product.unit,p_ownership,coalesce(p_owner_party,''),coalesce(p_party,''),coalesce(p_reference,''),coalesce(p_source,'Manual inward'),coalesce(p_remarks,''),p_idempotency_key,v_user)
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.balvi_post_production(
  p_company_id uuid,p_idempotency_key text,p_production_date date,p_product_id bigint,
  p_quantity_produced numeric,p_planned_quantity numeric,p_rejected_quantity numeric,
  p_ownership text,p_owner_party text,p_order_ref text,p_customer text,p_department text,
  p_machine text,p_operator text,p_remarks text,p_consumption jsonb
) returns bigint language plpgsql security definer set search_path=''
as $$
declare v_user uuid; v_product public.finished_products%rowtype; v_id bigint; v_tx_id text; v_item record; v_balance numeric; v_accepted numeric;
begin
  v_user:=private.require_permission(p_company_id,'production.create');
  select id into v_id from public.production_entries where company_id=p_company_id and idempotency_key=p_idempotency_key;
  if v_id is not null then return v_id; end if;
  if coalesce(p_quantity_produced,0)<=0 or coalesce(p_planned_quantity,0)<0 or coalesce(p_rejected_quantity,0)<0 or p_rejected_quantity>p_quantity_produced then raise exception 'Enter valid produced, planned, and rejected quantities'; end if;
  if jsonb_typeof(coalesce(p_consumption,'[]'::jsonb))<>'array' then raise exception 'Raw material consumption must be a list'; end if;
  select * into v_product from public.finished_products where company_id=p_company_id and id=p_product_id and active for update;
  if not found then raise exception 'Active product not found'; end if;
  if p_ownership<>v_product.ownership or (p_ownership='Customer' and p_owner_party<>v_product.owner_party) then raise exception 'Production ownership must match the product owner'; end if;
  -- Lock material masters in stable order before verifying balances.
  for v_item in select c.material_id,sum(c.quantity)::numeric as quantity
    from jsonb_to_recordset(coalesce(p_consumption,'[]'::jsonb)) as c(material_id text,quantity numeric)
    group by c.material_id order by c.material_id
  loop
    if nullif(v_item.material_id,'') is null or coalesce(v_item.quantity,0)<=0 then raise exception 'Each material consumption must have an item and positive quantity'; end if;
    perform 1 from public.materials where company_id=p_company_id and id=v_item.material_id and active for update;
    if not found then raise exception 'Consumed raw material is missing or inactive: %',v_item.material_id; end if;
    select opening_quantity+coalesce((select sum(case when t.movement='Inward' then t.quantity else -t.quantity end) from public.material_transactions t where t.company_id=p_company_id and t.material_id=v_item.material_id),0)
      into v_balance from public.materials where company_id=p_company_id and id=v_item.material_id;
    if v_item.quantity>v_balance then raise exception 'Insufficient raw material stock for %. Available: %',v_item.material_id,v_balance; end if;
  end loop;
  v_accepted:=p_quantity_produced-p_rejected_quantity;
  insert into public.production_entries(company_id,entry_no,idempotency_key,production_date,product_id,quantity_produced,planned_quantity,rejected_quantity,accepted_quantity,unit,ownership,owner_party,order_ref,customer,department,machine,operator,remarks,created_by)
  values(p_company_id,'PR-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,10)),p_idempotency_key,p_production_date,p_product_id,p_quantity_produced,coalesce(p_planned_quantity,0),p_rejected_quantity,v_accepted,v_product.unit,p_ownership,coalesce(p_owner_party,''),coalesce(p_order_ref,''),coalesce(p_customer,''),coalesce(p_department,''),coalesce(p_machine,''),coalesce(p_operator,''),coalesce(p_remarks,''),v_user)
  returning id into v_id;
  if v_accepted>0 then
    insert into public.finished_stock_transactions(company_id,tx_no,tx_date,product_id,tx_type,direction,quantity,unit,ownership,owner_party,party,reference,source,remarks,idempotency_key,production_id,created_by)
    values(p_company_id,'FG-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,10)),p_production_date,p_product_id,'Production',1,v_accepted,v_product.unit,p_ownership,coalesce(p_owner_party,''),coalesce(p_customer,''),coalesce(p_order_ref,''),'Production',coalesce(p_remarks,''),p_idempotency_key||':finished',v_id,v_user);
  end if;
  for v_item in select c.material_id,sum(c.quantity)::numeric as quantity
    from jsonb_to_recordset(coalesce(p_consumption,'[]'::jsonb)) as c(material_id text,quantity numeric)
    group by c.material_id order by c.material_id
  loop
    insert into public.material_transactions(company_id,idempotency_key,material_id,transaction_date,movement,quantity,party,reference,remarks,source,created_by)
    values(p_company_id,p_idempotency_key||':raw:'||v_item.material_id,v_item.material_id,p_production_date,'Outward',v_item.quantity,coalesce(p_customer,''),'Production '||v_id,coalesce(p_remarks,''),'Production',v_user)
    returning id into v_tx_id;
    insert into public.raw_consumptions(company_id,production_id,material_id,material_transaction_id,quantity,unit)
    select p_company_id,v_id,v_item.material_id,v_tx_id,v_item.quantity,m.unit from public.materials m where m.company_id=p_company_id and m.id=v_item.material_id;
  end loop;
  return v_id;
end;
$$;

create or replace function public.balvi_post_dispatch(
  p_company_id uuid,p_idempotency_key text,p_dispatch_date date,p_product_id bigint,p_quantity numeric,
  p_ownership text,p_owner_party text,p_party text,p_order_ref text,p_challan text,p_vehicle text,
  p_destination text,p_remarks text,p_authorized_by text,p_authorization_reason text
) returns bigint language plpgsql security definer set search_path=''
as $$
declare v_user uuid; v_product public.finished_products%rowtype; v_id bigint; v_balance numeric;
begin
  v_user:=private.require_permission(p_company_id,'dispatch.create');
  select id into v_id from public.dispatch_entries where company_id=p_company_id and idempotency_key=p_idempotency_key;
  if v_id is not null then return v_id; end if;
  if nullif(trim(coalesce(p_party,'')),'') is null or coalesce(p_quantity,0)<=0 then raise exception 'Dispatch party and positive quantity are required'; end if;
  select * into v_product from public.finished_products where company_id=p_company_id and id=p_product_id and active for update;
  if not found then raise exception 'Active product not found'; end if;
  if p_ownership<>v_product.ownership or (p_ownership='Customer' and p_owner_party<>v_product.owner_party) then raise exception 'Dispatch ownership must match the product owner'; end if;
  select coalesce(sum(direction*quantity),0) into v_balance from public.finished_stock_transactions
  where company_id=p_company_id and product_id=p_product_id and ownership=p_ownership and owner_party=coalesce(p_owner_party,'');
  if p_quantity>v_balance then raise exception 'Insufficient finished stock. Current balance: %',v_balance; end if;
  insert into public.dispatch_entries(company_id,dispatch_no,idempotency_key,dispatch_date,product_id,quantity,unit,ownership,owner_party,party,order_ref,challan,vehicle,destination,remarks,authorized_by,authorization_reason,created_by)
  values(p_company_id,'DP-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,10)),p_idempotency_key,p_dispatch_date,p_product_id,p_quantity,v_product.unit,p_ownership,coalesce(p_owner_party,''),trim(p_party),coalesce(p_order_ref,''),coalesce(p_challan,''),coalesce(p_vehicle,''),coalesce(p_destination,''),coalesce(p_remarks,''),coalesce(p_authorized_by,''),coalesce(p_authorization_reason,''),v_user)
  returning id into v_id;
  insert into public.finished_stock_transactions(company_id,tx_no,tx_date,product_id,tx_type,direction,quantity,unit,ownership,owner_party,party,reference,source,remarks,idempotency_key,dispatch_id,authorized_by,created_by)
  values(p_company_id,'FG-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,10)),p_dispatch_date,p_product_id,'Dispatch',-1,p_quantity,v_product.unit,p_ownership,coalesce(p_owner_party,''),trim(p_party),coalesce(p_challan,''),'Dispatch',coalesce(p_remarks,''),p_idempotency_key||':finished',v_id,coalesce(p_authorized_by,''),v_user);
  return v_id;
end;
$$;

create or replace function public.balvi_reverse_material_transaction(
  p_company_id uuid,p_transaction_id text,p_idempotency_key text,p_reason text
) returns text language plpgsql security definer set search_path=''
as $$
declare v_user uuid; v_original public.material_transactions%rowtype; v_material public.materials%rowtype; v_balance numeric; v_id text; v_move text;
begin
  v_user:=private.require_permission(p_company_id,'transactions.delete');
  select id into v_id from public.material_transactions where company_id=p_company_id and idempotency_key=p_idempotency_key;
  if v_id is not null then return v_id; end if;
  select * into v_original from public.material_transactions where company_id=p_company_id and id=p_transaction_id;
  if not found then raise exception 'Original material movement not found'; end if;
  if v_original.source='Production' then raise exception 'Use the production reversal action for production consumption'; end if;
  perform 1 from public.materials where company_id=p_company_id and id=v_original.material_id for update;
  select * into v_original from public.material_transactions where company_id=p_company_id and id=p_transaction_id for update;
  if exists(select 1 from public.material_transactions where company_id=p_company_id and reverses_transaction_id=p_transaction_id) then raise exception 'This movement is already reversed'; end if;
  select opening_quantity+coalesce((select sum(case when t.movement='Inward' then t.quantity else -t.quantity end) from public.material_transactions t where t.company_id=p_company_id and t.material_id=v_original.material_id),0)
  into v_balance from public.materials where company_id=p_company_id and id=v_original.material_id;
  v_move:=case when v_original.movement='Inward' then 'Outward' else 'Inward' end;
  if v_move='Outward' and v_original.quantity>v_balance then raise exception 'The material has already been consumed; its receipt cannot be reversed'; end if;
  insert into public.material_transactions(company_id,idempotency_key,material_id,transaction_date,movement,quantity,party,reference,location,remarks,source,created_by,reverses_transaction_id)
  values(p_company_id,p_idempotency_key,v_original.material_id,current_date,v_move,v_original.quantity,v_original.party,v_original.id, v_original.location,'Reversal: '||coalesce(nullif(trim(p_reason),''),'correction'),'Reversal',v_user,p_transaction_id)
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.balvi_reverse_production(p_company_id uuid,p_production_id bigint,p_idempotency_key text,p_reason text)
returns bigint language plpgsql security definer set search_path=''
as $$
declare v_user uuid; v_entry public.production_entries%rowtype; v_product public.finished_products%rowtype; v_stock numeric; v_newtx bigint; v_item record; v_rawtx text; v_originaltx bigint;
begin
  v_user:=private.require_permission(p_company_id,'production.reverse');
  select id into v_newtx from public.finished_stock_transactions where company_id=p_company_id and idempotency_key=p_idempotency_key;
  if v_newtx is not null then return v_newtx; end if;
  select * into v_entry from public.production_entries where company_id=p_company_id and id=p_production_id for update;
  if not found then raise exception 'Production entry not found'; end if;
  if v_entry.reversed_at is not null then raise exception 'Production entry is already reversed'; end if;
  select * into v_product from public.finished_products where company_id=p_company_id and id=v_entry.product_id for update;
  if v_entry.accepted_quantity>0 then
    select coalesce(sum(direction*quantity),0) into v_stock from public.finished_stock_transactions
    where company_id=p_company_id and product_id=v_entry.product_id and ownership=v_entry.ownership and owner_party=v_entry.owner_party;
    if v_stock<v_entry.accepted_quantity then raise exception 'Not enough finished stock remains to reverse this production'; end if;
    select id into v_originaltx from public.finished_stock_transactions where company_id=p_company_id and production_id=p_production_id and direction=1 order by id limit 1;
    insert into public.finished_stock_transactions(company_id,tx_no,tx_date,product_id,tx_type,direction,quantity,unit,ownership,owner_party,party,reference,source,remarks,idempotency_key,production_id,reverses_transaction_id,created_by)
    values(p_company_id,'FG-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,10)),current_date,v_entry.product_id,'Production reversal',-1,v_entry.accepted_quantity,v_entry.unit,v_entry.ownership,v_entry.owner_party,v_entry.customer,v_entry.entry_no,'Production reversal',coalesce(nullif(trim(p_reason),''),'Production correction'),p_idempotency_key,p_production_id,v_originaltx,v_user)
    returning id into v_newtx;
  else
    v_newtx:=0;
  end if;
  for v_item in select rc.material_id,sum(rc.quantity)::numeric as quantity,min(rc.unit) as unit
    from public.raw_consumptions rc where rc.company_id=p_company_id and rc.production_id=p_production_id group by rc.material_id order by rc.material_id
  loop
    perform 1 from public.materials where company_id=p_company_id and id=v_item.material_id for update;
    insert into public.material_transactions(company_id,idempotency_key,material_id,transaction_date,movement,quantity,party,reference,remarks,source,created_by)
    values(p_company_id,p_idempotency_key||':raw:'||v_item.material_id,v_item.material_id,current_date,'Inward',v_item.quantity,v_entry.customer,'Reversal of '||v_entry.entry_no,coalesce(nullif(trim(p_reason),''),'Production correction'),'Production reversal',v_user)
    returning id into v_rawtx;
  end loop;
  update public.production_entries set reversed_at=now() where company_id=p_company_id and id=p_production_id;
  return v_newtx;
end;
$$;

create or replace function public.balvi_reverse_dispatch(p_company_id uuid,p_dispatch_id bigint,p_idempotency_key text,p_reason text)
returns bigint language plpgsql security definer set search_path=''
as $$
declare v_user uuid; v_entry public.dispatch_entries%rowtype; v_original bigint; v_newtx bigint;
begin
  v_user:=private.require_permission(p_company_id,'dispatch.reverse');
  select id into v_newtx from public.finished_stock_transactions where company_id=p_company_id and idempotency_key=p_idempotency_key;
  if v_newtx is not null then return v_newtx; end if;
  select * into v_entry from public.dispatch_entries where company_id=p_company_id and id=p_dispatch_id for update;
  if not found then raise exception 'Dispatch record not found'; end if;
  if v_entry.reversed_at is not null then raise exception 'Dispatch is already reversed'; end if;
  perform 1 from public.finished_products where company_id=p_company_id and id=v_entry.product_id for update;
  select id into v_original from public.finished_stock_transactions where company_id=p_company_id and dispatch_id=p_dispatch_id and direction=-1 order by id limit 1;
  insert into public.finished_stock_transactions(company_id,tx_no,tx_date,product_id,tx_type,direction,quantity,unit,ownership,owner_party,party,reference,source,remarks,idempotency_key,dispatch_id,reverses_transaction_id,created_by)
  values(p_company_id,'FG-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,10)),current_date,v_entry.product_id,'Dispatch reversal',1,v_entry.quantity,v_entry.unit,v_entry.ownership,v_entry.owner_party,v_entry.party,v_entry.dispatch_no,'Dispatch reversal',coalesce(nullif(trim(p_reason),''),'Dispatch correction'),p_idempotency_key,p_dispatch_id,v_original,v_user)
  returning id into v_newtx;
  update public.dispatch_entries set reversed_at=now() where company_id=p_company_id and id=p_dispatch_id;
  return v_newtx;
end;
$$;

create or replace function public.balvi_reverse_finished_inward(p_company_id uuid,p_transaction_id bigint,p_idempotency_key text,p_reason text)
returns bigint language plpgsql security definer set search_path=''
as $$
declare v_user uuid; v_original public.finished_stock_transactions%rowtype; v_balance numeric; v_newtx bigint;
begin
  v_user:=private.require_permission(p_company_id,'finished.delete');
  select id into v_newtx from public.finished_stock_transactions where company_id=p_company_id and idempotency_key=p_idempotency_key;
  if v_newtx is not null then return v_newtx; end if;
  select * into v_original from public.finished_stock_transactions where company_id=p_company_id and id=p_transaction_id for update;
  if not found or v_original.direction<>1 or v_original.tx_type<>'Inward' then raise exception 'Only a manual finished inward can be reversed here'; end if;
  if v_original.production_id is not null or v_original.dispatch_id is not null then raise exception 'Use the matching production or dispatch reversal action'; end if;
  perform 1 from public.finished_products where company_id=p_company_id and id=v_original.product_id for update;
  if exists(select 1 from public.finished_stock_transactions where company_id=p_company_id and reverses_transaction_id=p_transaction_id) then raise exception 'This finished inward is already reversed'; end if;
  select coalesce(sum(direction*quantity),0) into v_balance from public.finished_stock_transactions where company_id=p_company_id and product_id=v_original.product_id and ownership=v_original.ownership and owner_party=v_original.owner_party;
  if v_balance<v_original.quantity then raise exception 'The received quantity has already been consumed and cannot be reversed'; end if;
  insert into public.finished_stock_transactions(company_id,tx_no,tx_date,product_id,tx_type,direction,quantity,unit,ownership,owner_party,party,reference,source,remarks,idempotency_key,reverses_transaction_id,created_by)
  values(p_company_id,'FG-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,10)),current_date,v_original.product_id,'Inward reversal',-1,v_original.quantity,v_original.unit,v_original.ownership,v_original.owner_party,v_original.party,v_original.tx_no,'Inward reversal',coalesce(nullif(trim(p_reason),''),'Inward correction'),p_idempotency_key,p_transaction_id,v_user)
  returning id into v_newtx;
  return v_newtx;
end;
$$;

create or replace function public.balvi_set_master_active(p_company_id uuid,p_entity text,p_text_id text,p_numeric_id bigint,p_active boolean)
returns void language plpgsql security definer set search_path=''
as $$
declare v_user uuid; v_balance numeric; v_has_stock boolean; v_permission text; v_material public.materials%rowtype;
begin
  v_permission:=case p_entity when 'materials' then case when p_active then 'materials.update' else 'materials.delete' end
    when 'instruments' then case when p_active then 'instruments.update' else 'instruments.delete' end
    when 'finished_products' then case when p_active then 'finished.update' else 'finished.delete' end
    when 'parties' then case when p_active then 'parties.update' else 'parties.delete' end
    else null end;
  if v_permission is null then raise exception 'Unsupported master record'; end if;
  v_user:=private.require_permission(p_company_id,v_permission);
  if p_entity='materials' then
    select * into strict v_material from public.materials where company_id=p_company_id and id=p_text_id for update;
    if not p_active then
      select opening_quantity+coalesce((select sum(case when movement='Inward' then quantity else -quantity end) from public.material_transactions where company_id=p_company_id and material_id=p_text_id),0)
      into v_balance from public.materials where company_id=p_company_id and id=p_text_id;
      if v_balance<>0 then raise exception 'Use or adjust all remaining stock before deactivating this material'; end if;
    end if;
    update public.materials set active=p_active,updated_at=now(),updated_by=v_user where company_id=p_company_id and id=p_text_id;
  elsif p_entity='instruments' then
    update public.instruments set active=p_active,updated_at=now(),updated_by=v_user where company_id=p_company_id and id=p_text_id;
    if not found then raise exception 'Instrument not found'; end if;
  elsif p_entity='finished_products' then
    perform 1 from public.finished_products where company_id=p_company_id and id=p_numeric_id for update;
    if not found then raise exception 'Finished product not found'; end if;
    if not p_active then
      select coalesce(bool_or(balance<>0),false) into v_has_stock from (
        select ownership,owner_party,sum(direction*quantity) as balance from public.finished_stock_transactions where company_id=p_company_id and product_id=p_numeric_id group by ownership,owner_party
      ) balances;
      if v_has_stock then raise exception 'Use or adjust all finished stock before deactivating this product'; end if;
    end if;
    update public.finished_products set active=p_active,updated_at=now(),updated_by=v_user where company_id=p_company_id and id=p_numeric_id;
  elsif p_entity='parties' then
    update public.parties set active=p_active,updated_at=now(),updated_by=v_user where company_id=p_company_id and id=p_text_id;
    if not found then raise exception 'Party not found'; end if;
  end if;
end;
$$;

create or replace function public.balvi_update_role_permission(p_company_id uuid,p_role_id uuid,p_permission_key text,p_allowed boolean)
returns void language plpgsql security definer set search_path=''
as $$
declare v_user uuid; v_role_key text;
begin
  v_user:=private.require_permission(p_company_id,'permissions.manage');
  select role_key into v_role_key from public.company_roles where company_id=p_company_id and id=p_role_id for update;
  if v_role_key is null then raise exception 'Role not found'; end if;
  if v_role_key='admin' then raise exception 'Administrator permissions are fixed'; end if;
  if not exists(select 1 from public.permission_catalog where permission_key=p_permission_key) then raise exception 'Permission not found'; end if;
  insert into public.role_permissions(company_id,role_id,permission_key,allowed,updated_at)
  values(p_company_id,p_role_id,p_permission_key,p_allowed,now())
  on conflict(company_id,role_id,permission_key) do update set allowed=excluded.allowed,updated_at=now();
end;
$$;

create or replace function public.balvi_admin_update_member(p_company_id uuid,p_target_user_id uuid,p_role_id uuid,p_status text)
returns void language plpgsql security definer set search_path=''
as $$
declare v_user uuid; v_old_role uuid; v_old_key text; v_new_key text; v_admin_count integer;
begin
  v_user:=private.require_permission(p_company_id,'users.manage');
  if p_status not in ('active','disabled') then raise exception 'Unsupported membership status'; end if;
  perform 1 from public.companies where id=p_company_id for update;
  select role_id into v_old_role from public.company_memberships where company_id=p_company_id and user_id=p_target_user_id for update;
  if v_old_role is null then raise exception 'Company member not found'; end if;
  select role_key into v_old_key from public.company_roles where company_id=p_company_id and id=v_old_role;
  select role_key into v_new_key from public.company_roles where company_id=p_company_id and id=p_role_id;
  if v_new_key is null then raise exception 'The selected role does not belong to this company'; end if;
  if p_target_user_id=v_user and (p_status<>'active' or v_new_key<>'admin') then raise exception 'You cannot deactivate or demote your own administrator account'; end if;
  if v_old_key='admin' and (v_new_key<>'admin' or p_status<>'active') then
    select count(*) into v_admin_count from public.company_memberships m join public.company_roles r on r.company_id=m.company_id and r.id=m.role_id
    where m.company_id=p_company_id and m.status='active' and r.role_key='admin' and m.user_id<>p_target_user_id;
    if v_admin_count<1 then raise exception 'The last active administrator cannot be demoted or deactivated'; end if;
  end if;
  update public.company_memberships set role_id=p_role_id,status=p_status,updated_at=now() where company_id=p_company_id and user_id=p_target_user_id;
end;
$$;

create or replace function public.balvi_update_settings(p_company_id uuid,p_quantity_precision smallint)
returns void language plpgsql security definer set search_path=''
as $$
declare v_user uuid;
begin
  v_user:=private.require_permission(p_company_id,'settings.update');
  if p_quantity_precision not in (0,2,3,4) then raise exception 'Choose a supported quantity precision'; end if;
  update public.erp_settings set quantity_precision=p_quantity_precision,updated_at=now(),updated_by=v_user where company_id=p_company_id;
  if not found then raise exception 'Company settings are not initialized'; end if;
end;
$$;

revoke all on function private.require_permission(uuid,text) from public,anon;
revoke all on function private.set_calibration_due_date() from public,anon,authenticated;
revoke all on function private.sync_instrument_calibration() from public,anon,authenticated;
revoke all on function public.balvi_has_permission(uuid,text) from public,anon;
revoke all on function public.balvi_save_party(uuid,text,text,text,text,text,text) from public,anon;
revoke all on function public.balvi_set_master_active(uuid,text,text,bigint,boolean) from public,anon;
revoke all on function public.balvi_save_material(uuid,text,text,text,text,text,text,text,text,text,text,text,text,numeric,numeric,text,text,text,text) from public,anon;
revoke all on function public.balvi_post_material_transaction(uuid,text,text,date,text,numeric,text,text,text,text) from public,anon;
revoke all on function public.balvi_save_instrument(uuid,text,text,text,text,text,text,text,text,text,text,integer,text,text,text,text) from public,anon;
revoke all on function public.balvi_save_calibration(uuid,text,text,date,text,text,text,text) from public,anon;
revoke all on function public.balvi_save_finished_product(uuid,bigint,text,text,text,text,text,text,text,text,text,numeric,numeric,text,text,text,text) from public,anon;
revoke all on function public.balvi_post_finished_inward(uuid,text,bigint,date,numeric,text,text,text,text,text,text) from public,anon;
revoke all on function public.balvi_post_production(uuid,text,date,bigint,numeric,numeric,numeric,text,text,text,text,text,text,text,text,jsonb) from public,anon;
revoke all on function public.balvi_post_dispatch(uuid,text,date,bigint,numeric,text,text,text,text,text,text,text,text,text,text) from public,anon;
revoke all on function public.balvi_reverse_material_transaction(uuid,text,text,text) from public,anon;
revoke all on function public.balvi_reverse_production(uuid,bigint,text,text) from public,anon;
revoke all on function public.balvi_reverse_dispatch(uuid,bigint,text,text) from public,anon;
revoke all on function public.balvi_reverse_finished_inward(uuid,bigint,text,text) from public,anon;
revoke all on function public.balvi_update_role_permission(uuid,uuid,text,boolean) from public,anon;
revoke all on function public.balvi_admin_update_member(uuid,uuid,uuid,text) from public,anon;
revoke all on function public.balvi_update_settings(uuid,smallint) from public,anon;
grant execute on function public.balvi_has_permission(uuid,text),
  public.balvi_save_party(uuid,text,text,text,text,text,text),
  public.balvi_set_master_active(uuid,text,text,bigint,boolean),
  public.balvi_save_material(uuid,text,text,text,text,text,text,text,text,text,text,text,text,numeric,numeric,text,text,text,text),
  public.balvi_post_material_transaction(uuid,text,text,date,text,numeric,text,text,text,text),
  public.balvi_save_instrument(uuid,text,text,text,text,text,text,text,text,text,text,integer,text,text,text,text),
  public.balvi_save_calibration(uuid,text,text,date,text,text,text,text),
  public.balvi_save_finished_product(uuid,bigint,text,text,text,text,text,text,text,text,text,numeric,numeric,text,text,text,text),
  public.balvi_post_finished_inward(uuid,text,bigint,date,numeric,text,text,text,text,text,text),
  public.balvi_post_production(uuid,text,date,bigint,numeric,numeric,numeric,text,text,text,text,text,text,text,text,jsonb),
  public.balvi_post_dispatch(uuid,text,date,bigint,numeric,text,text,text,text,text,text,text,text,text,text),
  public.balvi_reverse_material_transaction(uuid,text,text,text),
  public.balvi_reverse_production(uuid,bigint,text,text),
  public.balvi_reverse_dispatch(uuid,bigint,text,text),
  public.balvi_reverse_finished_inward(uuid,bigint,text,text),
  public.balvi_update_role_permission(uuid,uuid,text,boolean),
  public.balvi_admin_update_member(uuid,uuid,uuid,text),
  public.balvi_update_settings(uuid,smallint) to authenticated;

commit;
