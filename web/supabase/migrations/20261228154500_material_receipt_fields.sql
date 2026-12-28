begin;

alter table public.materials
  add column if not exists date_of_receipt date,
  add column if not exists party_name text not null default '',
  add column if not exists party_bill_no text not null default '',
  add column if not exists party_bill_date date,
  add column if not exists vehicle_no text not null default '',
  add column if not exists weight_qty numeric(18,6) not null default 0,
  add column if not exists weight_unit text not null default 'kg',
  add column if not exists pcs_qty numeric(18,6) not null default 0,
  add column if not exists party_batch_no text not null default '',
  add column if not exists heat_no text not null default '',
  add column if not exists po_no text not null default '',
  add column if not exists po_date date,
  add column if not exists item_to_be_produced text not null default '',
  add column if not exists expected_qty_to_produce numeric(18,6) not null default 0,
  add column if not exists production_location text not null default '';

drop function if exists public.balvi_save_material(
  uuid,text,text,text,text,text,text,text,text,text,text,text,text,numeric,numeric,text,text,text,text
);

drop function if exists public.balvi_save_material(
  uuid,text,text,text,text,text,text,text,text,text,text,text,text,numeric,numeric,text,text,text,text,
  date,text,text,date,text,numeric,numeric,text,text,text,date,text,numeric,text
);

create or replace function public.balvi_save_material(
  p_company_id uuid,p_id text,p_code text,p_name text,p_material_type text,p_grade text,
  p_shape text,p_diameter text,p_thickness text,p_width text,p_length text,p_dimensions text,
  p_unit text,p_opening_quantity numeric,p_minimum_quantity numeric,p_ownership text,
  p_owner_party text,p_location text,p_notes text,
  p_date_of_receipt date default null,
  p_party_name text default '',
  p_party_bill_no text default '',
  p_party_bill_date date default null,
  p_vehicle_no text default '',
  p_weight_qty numeric default 0,
  p_weight_unit text default 'kg',
  p_pcs_qty numeric default 0,
  p_party_batch_no text default '',
  p_heat_no text default '',
  p_po_no text default '',
  p_po_date date default null,
  p_item_to_be_produced text default '',
  p_expected_qty_to_produce numeric default 0,
  p_production_location text default ''
) returns text language plpgsql security definer set search_path=''
as $$
declare v_user uuid; v_id text;
begin
  v_user := private.require_permission(p_company_id,case when coalesce(p_id,'')='' then 'materials.create' else 'materials.update' end);
  if nullif(trim(p_code),'') is null or nullif(trim(p_name),'') is null or nullif(trim(p_unit),'') is null then
    raise exception 'Batch ID, item name, and UOM are required';
  end if;
  if coalesce(p_opening_quantity,0)<0 or coalesce(p_minimum_quantity,0)<0 or coalesce(p_weight_qty,0)<0 or coalesce(p_pcs_qty,0)<0 or coalesce(p_expected_qty_to_produce,0)<0 then
    raise exception 'Quantities cannot be negative';
  end if;
  if coalesce(p_ownership,'Company')='Customer' and nullif(trim(coalesce(p_owner_party,'')),'') is null then
    raise exception 'Customer-owned material requires an owner';
  end if;
  if nullif(coalesce(p_id,''),'') is null then
    insert into public.materials(
      company_id,code,name,material_type,grade,shape,diameter,thickness,width,length,dimensions,
      unit,opening_quantity,minimum_quantity,ownership,owner_party,location,notes,
      date_of_receipt,party_name,party_bill_no,party_bill_date,vehicle_no,
      weight_qty,weight_unit,pcs_qty,party_batch_no,heat_no,po_no,po_date,
      item_to_be_produced,expected_qty_to_produce,production_location,
      created_by,updated_by
    )
    values(
      p_company_id,trim(p_code),trim(p_name),coalesce(p_material_type,''),coalesce(p_grade,''),coalesce(p_shape,''),coalesce(p_diameter,''),coalesce(p_thickness,''),coalesce(p_width,''),coalesce(p_length,''),coalesce(p_dimensions,''),
      trim(p_unit),coalesce(p_opening_quantity,0),coalesce(p_minimum_quantity,0),coalesce(p_ownership,'Company'),coalesce(p_owner_party,''),coalesce(p_location,''),coalesce(p_notes,''),
      p_date_of_receipt,coalesce(p_party_name,''),coalesce(p_party_bill_no,''),p_party_bill_date,coalesce(p_vehicle_no,''),
      coalesce(p_weight_qty,0),coalesce(nullif(trim(p_weight_unit),''),'kg'),coalesce(p_pcs_qty,0),coalesce(p_party_batch_no,''),coalesce(p_heat_no,''),coalesce(p_po_no,''),p_po_date,
      coalesce(p_item_to_be_produced,''),coalesce(p_expected_qty_to_produce,0),coalesce(p_production_location,''),
      v_user,v_user
    )
    returning id into v_id;
  else
    perform 1 from public.materials where company_id=p_company_id and id=p_id for update;
    if not found then raise exception 'Material not found'; end if;
    if exists(select 1 from public.material_transactions where company_id=p_company_id and material_id=p_id)
       and exists(select 1 from public.materials where company_id=p_company_id and id=p_id and opening_quantity<>coalesce(p_opening_quantity,0)) then
      raise exception 'Opening balance is locked after movements exist. Use a stock movement to adjust it.';
    end if;
    update public.materials set
      code=trim(p_code),name=trim(p_name),material_type=coalesce(p_material_type,''),grade=coalesce(p_grade,''),shape=coalesce(p_shape,''),diameter=coalesce(p_diameter,''),thickness=coalesce(p_thickness,''),width=coalesce(p_width,''),length=coalesce(p_length,''),dimensions=coalesce(p_dimensions,''),
      unit=trim(p_unit),opening_quantity=coalesce(p_opening_quantity,0),minimum_quantity=coalesce(p_minimum_quantity,0),ownership=coalesce(p_ownership,'Company'),owner_party=coalesce(p_owner_party,''),location=coalesce(p_location,''),notes=coalesce(p_notes,''),
      date_of_receipt=p_date_of_receipt,party_name=coalesce(p_party_name,''),party_bill_no=coalesce(p_party_bill_no,''),party_bill_date=p_party_bill_date,vehicle_no=coalesce(p_vehicle_no,''),
      weight_qty=coalesce(p_weight_qty,0),weight_unit=coalesce(nullif(trim(p_weight_unit),''),'kg'),pcs_qty=coalesce(p_pcs_qty,0),party_batch_no=coalesce(p_party_batch_no,''),heat_no=coalesce(p_heat_no,''),po_no=coalesce(p_po_no,''),po_date=p_po_date,
      item_to_be_produced=coalesce(p_item_to_be_produced,''),expected_qty_to_produce=coalesce(p_expected_qty_to_produce,0),production_location=coalesce(p_production_location,''),
      updated_at=now(),updated_by=v_user
    where company_id=p_company_id and id=p_id returning id into v_id;
    if v_id is null then raise exception 'Material not found'; end if;
  end if;
  return v_id;
end;
$$;

revoke all on function public.balvi_save_material(
  uuid,text,text,text,text,text,text,text,text,text,text,text,text,numeric,numeric,text,text,text,text,
  date,text,text,date,text,numeric,text,numeric,text,text,text,date,text,numeric,text
) from public,anon;

grant execute on function public.balvi_save_material(
  uuid,text,text,text,text,text,text,text,text,text,text,text,text,numeric,numeric,text,text,text,text,
  date,text,text,date,text,numeric,text,numeric,text,text,text,date,text,numeric,text
) to authenticated;

commit;
