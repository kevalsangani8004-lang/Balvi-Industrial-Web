create or replace function public.balvi_delete_finished_product(p_company_id uuid,p_product_id bigint)
returns void language plpgsql security definer set search_path=''
as $$
declare v_user uuid;
begin
  v_user:=private.require_permission(p_company_id,'finished.delete');
  perform 1 from public.finished_products where company_id=p_company_id and id=p_product_id for update;
  if not found then raise exception 'Finished product not found'; end if;
  if exists(select 1 from public.finished_bom where company_id=p_company_id and product_id=p_product_id)
    or exists(select 1 from public.finished_stock_transactions where company_id=p_company_id and product_id=p_product_id)
    or exists(select 1 from public.production_entries where company_id=p_company_id and product_id=p_product_id)
    or exists(select 1 from public.dispatch_entries where company_id=p_company_id and product_id=p_product_id)
    or exists(select 1 from public.warehouse_box_items where company_id=p_company_id and product_id=p_product_id)
  then
    raise exception 'This finished product cannot be deleted because stock, BOM, production or dispatch records depend on it';
  end if;
  delete from public.finished_products where company_id=p_company_id and id=p_product_id;
end;
$$;

revoke all on function public.balvi_delete_finished_product(uuid,bigint) from public,anon;
grant execute on function public.balvi_delete_finished_product(uuid,bigint) to authenticated;
