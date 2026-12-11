begin;

-- BALVI ERP shared-company schema. Business writes are intentionally exposed
-- through validated RPC functions added in later stage migrations.
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create table if not exists public.companies (
  id uuid primary key default gen_random_uuid(),
  legal_name text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists public.permission_catalog (
  permission_key text primary key,
  module_key text not null,
  action_key text not null,
  description text not null
);

create table if not exists public.company_roles (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  role_key text not null,
  display_name text not null,
  is_system boolean not null default false,
  created_at timestamptz not null default now(),
  unique (company_id, id),
  unique (company_id, role_key)
);

create table if not exists public.company_memberships (
  company_id uuid not null references public.companies(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role_id uuid not null,
  display_name text not null default '',
  status text not null default 'active' check (status in ('active','invited','disabled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (company_id, user_id),
  foreign key (company_id, role_id) references public.company_roles(company_id, id)
);

create table if not exists public.role_permissions (
  company_id uuid not null,
  role_id uuid not null,
  permission_key text not null references public.permission_catalog(permission_key),
  allowed boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (company_id, role_id, permission_key),
  foreign key (company_id, role_id) references public.company_roles(company_id, id)
);

create table if not exists public.erp_settings (
  company_id uuid primary key references public.companies(id) on delete cascade,
  quantity_precision smallint not null default 3 check (quantity_precision in (0,2,3,4)),
  negative_stock_policy text not null default 'block' check (negative_stock_policy in ('block','warn')),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id)
);

create table if not exists public.materials (
  company_id uuid not null references public.companies(id) on delete cascade,
  id text not null default gen_random_uuid()::text,
  code text not null,
  name text not null,
  material_type text not null default '',
  grade text not null default '',
  shape text not null default '',
  diameter text not null default '',
  thickness text not null default '',
  width text not null default '',
  length text not null default '',
  dimensions text not null default '',
  unit text not null,
  opening_quantity numeric(18,6) not null default 0 check (opening_quantity >= 0),
  minimum_quantity numeric(18,6) not null default 0 check (minimum_quantity >= 0),
  ownership text not null default 'Company',
  owner_party text not null default '',
  location text not null default '',
  notes text not null default '',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users(id),
  updated_by uuid references auth.users(id),
  primary key (company_id, id),
  unique (company_id, code)
);

create table if not exists public.material_transactions (
  company_id uuid not null references public.companies(id) on delete cascade,
  id text not null default gen_random_uuid()::text,
  idempotency_key text not null,
  material_id text not null,
  transaction_date date not null,
  movement text not null check (movement in ('Inward','Outward')),
  quantity numeric(18,6) not null check (quantity > 0),
  party text not null default '',
  reference text not null default '',
  location text not null default '',
  remarks text not null default '',
  source text not null default 'Manual',
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id),
  primary key (company_id, id),
  unique (company_id, idempotency_key),
  foreign key (company_id, material_id) references public.materials(company_id, id)
);

create table if not exists public.instruments (
  company_id uuid not null references public.companies(id) on delete cascade,
  id text not null default gen_random_uuid()::text,
  code text not null,
  name text not null,
  instrument_type text not null default '',
  make text not null default '',
  serial_number text not null default '',
  measurement_range text not null default '',
  resolution text not null default '',
  location text not null default '',
  owner text not null default '',
  last_calibration_date date,
  due_date date,
  interval_months integer not null default 12 check (interval_months > 0),
  agency text not null default '',
  certificate text not null default '',
  condition text not null default '',
  remarks text not null default '',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users(id),
  updated_by uuid references auth.users(id),
  primary key (company_id, id),
  unique (company_id, code)
);

create table if not exists public.calibration_records (
  company_id uuid not null references public.companies(id) on delete cascade,
  id text not null default gen_random_uuid()::text,
  instrument_id text not null,
  calibration_date date not null,
  result text not null,
  due_date date,
  agency text not null default '',
  certificate text not null default '',
  remarks text not null default '',
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id),
  primary key (company_id, id),
  foreign key (company_id, instrument_id) references public.instruments(company_id, id)
);

create table if not exists public.finished_products (
  company_id uuid not null references public.companies(id) on delete cascade,
  id bigint generated by default as identity,
  code text not null,
  name text not null,
  description text not null default '',
  category text not null default '',
  part_no text not null default '',
  revision text not null default '',
  material_grade text not null default '',
  dimensions text not null default '',
  unit text not null,
  weight_per_piece numeric(18,6) check (weight_per_piece is null or weight_per_piece >= 0),
  min_stock numeric(18,6) not null default 0 check (min_stock >= 0),
  location text not null default '',
  ownership text not null check (ownership in ('Company','Customer')),
  owner_party text not null default '',
  active boolean not null default true,
  remarks text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users(id),
  updated_by uuid references auth.users(id),
  primary key (company_id, id),
  unique (company_id, code)
);

-- Retained for backward-compatible archival/migration of existing product data.
create table if not exists public.finished_bom (
  company_id uuid not null references public.companies(id) on delete cascade,
  id bigint generated by default as identity,
  product_id bigint not null,
  material_id text not null,
  quantity_per_unit numeric(18,6) not null check (quantity_per_unit > 0),
  unit text not null,
  created_at timestamptz not null default now(),
  primary key (company_id, id),
  unique (company_id, product_id, material_id),
  foreign key (company_id, product_id) references public.finished_products(company_id, id),
  foreign key (company_id, material_id) references public.materials(company_id, id)
);

create table if not exists public.production_entries (
  company_id uuid not null references public.companies(id) on delete cascade,
  id bigint generated by default as identity,
  entry_no text not null,
  idempotency_key text not null,
  production_date date not null,
  product_id bigint not null,
  quantity_produced numeric(18,6) not null check (quantity_produced > 0),
  planned_quantity numeric(18,6) not null default 0 check (planned_quantity >= 0),
  rejected_quantity numeric(18,6) not null check (rejected_quantity >= 0),
  accepted_quantity numeric(18,6) not null check (accepted_quantity >= 0),
  unit text not null,
  ownership text not null check (ownership in ('Company','Customer')),
  owner_party text not null default '',
  order_ref text not null default '',
  customer text not null default '',
  department text not null default '',
  machine text not null default '',
  operator text not null default '',
  remarks text not null default '',
  reversed_at timestamptz,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id),
  primary key (company_id, id),
  unique (company_id, entry_no),
  unique (company_id, idempotency_key),
  check (rejected_quantity <= quantity_produced),
  check (accepted_quantity = quantity_produced - rejected_quantity),
  foreign key (company_id, product_id) references public.finished_products(company_id, id)
);

create table if not exists public.dispatch_entries (
  company_id uuid not null references public.companies(id) on delete cascade,
  id bigint generated by default as identity,
  dispatch_no text not null,
  idempotency_key text not null,
  dispatch_date date not null,
  product_id bigint not null,
  quantity numeric(18,6) not null check (quantity > 0),
  unit text not null,
  ownership text not null check (ownership in ('Company','Customer')),
  owner_party text not null default '',
  party text not null,
  order_ref text not null default '',
  challan text not null default '',
  vehicle text not null default '',
  destination text not null default '',
  remarks text not null default '',
  authorized_by text not null default '',
  authorization_reason text not null default '',
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id),
  primary key (company_id, id),
  unique (company_id, dispatch_no),
  unique (company_id, idempotency_key),
  foreign key (company_id, product_id) references public.finished_products(company_id, id)
);

create table if not exists public.finished_stock_transactions (
  company_id uuid not null references public.companies(id) on delete cascade,
  id bigint generated by default as identity,
  tx_no text not null,
  tx_date date not null,
  product_id bigint not null,
  tx_type text not null,
  direction smallint not null check (direction in (-1,0,1)),
  quantity numeric(18,6) not null check (quantity > 0),
  unit text not null,
  ownership text not null check (ownership in ('Company','Customer')),
  owner_party text not null default '',
  party text not null default '',
  reference text not null default '',
  source text not null default '',
  remarks text not null default '',
  idempotency_key text not null,
  production_id bigint,
  dispatch_id bigint,
  reverses_transaction_id bigint,
  authorized_by text not null default '',
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id),
  primary key (company_id, id),
  unique (company_id, tx_no),
  unique (company_id, idempotency_key),
  foreign key (company_id, product_id) references public.finished_products(company_id, id),
  foreign key (company_id, production_id) references public.production_entries(company_id, id),
  foreign key (company_id, dispatch_id) references public.dispatch_entries(company_id, id),
  foreign key (company_id, reverses_transaction_id) references public.finished_stock_transactions(company_id, id)
);

create table if not exists public.raw_consumptions (
  company_id uuid not null references public.companies(id) on delete cascade,
  id bigint generated by default as identity,
  production_id bigint not null,
  material_id text not null,
  material_transaction_id text not null,
  quantity numeric(18,6) not null check (quantity > 0),
  unit text not null,
  primary key (company_id, id),
  unique (company_id, material_transaction_id),
  foreign key (company_id, production_id) references public.production_entries(company_id, id) on delete cascade,
  foreign key (company_id, material_id) references public.materials(company_id, id),
  foreign key (company_id, material_transaction_id) references public.material_transactions(company_id, id)
);

create table if not exists public.raw_material_adjustments (
  company_id uuid not null references public.companies(id) on delete cascade,
  material_transaction_id text not null,
  acknowledged boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (company_id, material_transaction_id),
  foreign key (company_id, material_transaction_id) references public.material_transactions(company_id, id) on delete cascade
);

create index if not exists ix_material_transactions_material_date
  on public.material_transactions(company_id, material_id, transaction_date, created_at);
create index if not exists ix_instruments_due_date
  on public.instruments(company_id, due_date) where active;
create index if not exists ix_calibration_records_instrument_date
  on public.calibration_records(company_id, instrument_id, calibration_date desc);
create index if not exists ix_finished_products_active
  on public.finished_products(company_id, active, name);
create index if not exists ix_production_date
  on public.production_entries(company_id, production_date, product_id);
create index if not exists ix_dispatch_date
  on public.dispatch_entries(company_id, dispatch_date, product_id);
create index if not exists ix_finished_stock_product_date
  on public.finished_stock_transactions(company_id, product_id, tx_date, id);
create index if not exists ix_finished_stock_party_date
  on public.finished_stock_transactions(company_id, party, tx_date);

insert into public.companies (id, legal_name)
values ('8f8e6a70-2a3e-4f01-8a4a-3b1623c0b001', 'BALVI INDUSTRIAL CORPORATION')
on conflict (legal_name) do nothing;

insert into public.permission_catalog(permission_key,module_key,action_key,description) values
 ('dashboard.read','dashboard','read','View dashboard and alerts'),
 ('materials.read','materials','read','View materials and stock'),
 ('materials.create','materials','create','Add materials'),
 ('materials.update','materials','update','Edit materials'),
 ('materials.delete','materials','delete','Deactivate or remove materials'),
 ('transactions.read','transactions','read','View stock transactions and ledger'),
 ('transactions.create','transactions','create','Post inward and outward stock'),
 ('transactions.delete','transactions','delete','Correct or remove stock transactions'),
 ('instruments.read','calibration','read','View measuring instruments'),
 ('instruments.create','calibration','create','Register instruments'),
 ('instruments.update','calibration','update','Edit instrument details'),
 ('instruments.delete','calibration','delete','Deactivate or remove instruments'),
 ('calibrations.read','calibration','read_records','View calibration history'),
 ('calibrations.create','calibration','create_records','Post calibration records'),
 ('finished.read','finished','read','View finished products and stock'),
 ('finished.create','finished','create','Create finished products and inward records'),
 ('finished.update','finished','update','Edit finished product details'),
 ('finished.delete','finished','delete','Deactivate finished products'),
 ('production.read','production','read','View production entries and reports'),
 ('production.create','production','create','Post production and raw material consumption'),
 ('production.reverse','production','reverse','Reverse production records'),
 ('dispatch.read','dispatch','read','View dispatch records'),
 ('dispatch.create','dispatch','create','Post finished goods dispatch'),
 ('dispatch.reverse','dispatch','reverse','Reverse dispatch records'),
 ('reports.read','reports','read','View and export reports'),
 ('settings.read','settings','read','View company settings'),
 ('settings.update','settings','update','Change company settings'),
 ('users.read','users','read','View company users'),
 ('users.manage','users','manage','Create, deactivate, and assign users'),
 ('permissions.manage','permissions','manage','Change role permissions')
on conflict (permission_key) do update
set module_key=excluded.module_key, action_key=excluded.action_key, description=excluded.description;

insert into public.company_roles(company_id,role_key,display_name,is_system)
select c.id, r.role_key, r.display_name, true
from public.companies c
cross join (values ('admin','Administrator'),('manager','Manager'),('operator','Operator'),('viewer','Read only')) as r(role_key,display_name)
where c.legal_name='BALVI INDUSTRIAL CORPORATION'
on conflict (company_id,role_key) do update set display_name=excluded.display_name;

insert into public.role_permissions(company_id,role_id,permission_key,allowed)
select c.id, r.id, p.permission_key,
  case r.role_key
    when 'admin' then true
    when 'manager' then p.permission_key not in ('users.manage','permissions.manage')
    when 'operator' then p.permission_key in (
      'dashboard.read','materials.read','materials.create','materials.update',
      'transactions.read','transactions.create','instruments.read','instruments.create','instruments.update',
      'calibrations.read','calibrations.create','finished.read','finished.create','finished.update',
      'production.read','production.create','dispatch.read','dispatch.create','reports.read','settings.read')
    else p.action_key='read' or p.permission_key in ('calibrations.read','production.read','dispatch.read')
  end
from public.companies c
join public.company_roles r on r.company_id=c.id
cross join public.permission_catalog p
where c.legal_name='BALVI INDUSTRIAL CORPORATION'
on conflict (company_id,role_id,permission_key) do nothing;

insert into public.erp_settings(company_id)
select id from public.companies where legal_name='BALVI INDUSTRIAL CORPORATION'
on conflict (company_id) do nothing;

create or replace function private.is_active_member(p_company_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.company_memberships m
    where m.company_id=p_company_id and m.user_id=(select auth.uid()) and m.status='active'
  );
$$;

create or replace function private.has_permission(p_company_id uuid, p_permission_key text)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.company_memberships m
    join public.company_roles r on r.company_id=m.company_id and r.id=m.role_id
    where m.company_id=p_company_id
      and m.user_id=(select auth.uid())
      and m.status='active'
      and (
        r.role_key='admin'
        or exists (
          select 1 from public.role_permissions rp
          where rp.company_id=m.company_id and rp.role_id=m.role_id
            and rp.permission_key=p_permission_key and rp.allowed
        )
      )
  );
$$;

revoke all on function private.is_active_member(uuid) from public, anon;
revoke all on function private.has_permission(uuid,text) from public, anon;
grant execute on function private.is_active_member(uuid) to authenticated;
grant execute on function private.has_permission(uuid,text) to authenticated;

alter table public.companies enable row level security;
alter table public.permission_catalog enable row level security;
alter table public.company_roles enable row level security;
alter table public.company_memberships enable row level security;
alter table public.role_permissions enable row level security;
alter table public.erp_settings enable row level security;
alter table public.materials enable row level security;
alter table public.material_transactions enable row level security;
alter table public.instruments enable row level security;
alter table public.calibration_records enable row level security;
alter table public.finished_products enable row level security;
alter table public.finished_bom enable row level security;
alter table public.production_entries enable row level security;
alter table public.dispatch_entries enable row level security;
alter table public.finished_stock_transactions enable row level security;
alter table public.raw_consumptions enable row level security;
alter table public.raw_material_adjustments enable row level security;

-- The staging schema was initially applied through the dashboard SQL Editor.
-- Keep this migration safe to replay before CLI migration history is repaired.
drop policy if exists company_member_read on public.companies;
drop policy if exists permission_catalog_read on public.permission_catalog;
drop policy if exists company_roles_read on public.company_roles;
drop policy if exists memberships_read on public.company_memberships;
drop policy if exists role_permissions_read on public.role_permissions;
drop policy if exists erp_settings_read on public.erp_settings;
drop policy if exists materials_read on public.materials;
drop policy if exists material_transactions_read on public.material_transactions;
drop policy if exists instruments_read on public.instruments;
drop policy if exists calibration_records_read on public.calibration_records;
drop policy if exists finished_products_read on public.finished_products;
drop policy if exists finished_bom_read on public.finished_bom;
drop policy if exists production_entries_read on public.production_entries;
drop policy if exists dispatch_entries_read on public.dispatch_entries;
drop policy if exists finished_stock_transactions_read on public.finished_stock_transactions;
drop policy if exists raw_consumptions_read on public.raw_consumptions;
drop policy if exists raw_material_adjustments_read on public.raw_material_adjustments;

create policy company_member_read on public.companies for select to authenticated
  using (private.is_active_member(id));
create policy permission_catalog_read on public.permission_catalog for select to authenticated
  using (true);
create policy company_roles_read on public.company_roles for select to authenticated
  using (private.is_active_member(company_id));
create policy memberships_read on public.company_memberships for select to authenticated
  using ((user_id=(select auth.uid()) and status='active') or private.has_permission(company_id,'users.read'));
create policy role_permissions_read on public.role_permissions for select to authenticated
  using (private.is_active_member(company_id));
create policy erp_settings_read on public.erp_settings for select to authenticated
  using (private.has_permission(company_id,'settings.read'));
create policy materials_read on public.materials for select to authenticated
  using (private.has_permission(company_id,'materials.read'));
create policy material_transactions_read on public.material_transactions for select to authenticated
  using (private.has_permission(company_id,'transactions.read'));
create policy instruments_read on public.instruments for select to authenticated
  using (private.has_permission(company_id,'instruments.read'));
create policy calibration_records_read on public.calibration_records for select to authenticated
  using (private.has_permission(company_id,'calibrations.read'));
create policy finished_products_read on public.finished_products for select to authenticated
  using (private.has_permission(company_id,'finished.read'));
create policy finished_bom_read on public.finished_bom for select to authenticated
  using (private.has_permission(company_id,'finished.read'));
create policy production_entries_read on public.production_entries for select to authenticated
  using (private.has_permission(company_id,'production.read'));
create policy dispatch_entries_read on public.dispatch_entries for select to authenticated
  using (private.has_permission(company_id,'dispatch.read'));
create policy finished_stock_transactions_read on public.finished_stock_transactions for select to authenticated
  using (private.has_permission(company_id,'finished.read'));
create policy raw_consumptions_read on public.raw_consumptions for select to authenticated
  using (private.has_permission(company_id,'production.read'));
create policy raw_material_adjustments_read on public.raw_material_adjustments for select to authenticated
  using (private.has_permission(company_id,'production.read'));

-- No anonymous access. Client-side writes are withheld until the corresponding
-- validated, atomic RPC migration is installed for each module.
revoke all on table public.companies, public.permission_catalog, public.company_roles,
  public.company_memberships, public.role_permissions, public.erp_settings,
  public.materials, public.material_transactions, public.instruments,
  public.calibration_records, public.finished_products, public.finished_bom,
  public.production_entries, public.dispatch_entries, public.finished_stock_transactions,
  public.raw_consumptions, public.raw_material_adjustments from anon, authenticated;
grant select on table public.companies, public.permission_catalog, public.company_roles,
  public.company_memberships, public.role_permissions, public.erp_settings,
  public.materials, public.material_transactions, public.instruments,
  public.calibration_records, public.finished_products, public.finished_bom,
  public.production_entries, public.dispatch_entries, public.finished_stock_transactions,
  public.raw_consumptions, public.raw_material_adjustments to authenticated;

commit;
