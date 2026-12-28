begin;

alter table public.material_transactions
  add column if not exists batch_id text not null default '';

create unique index if not exists material_transactions_company_batch_id_uidx
  on public.material_transactions (company_id, batch_id)
  where batch_id <> '';

create or replace function public.balvi_post_material_transaction(
  p_company_id uuid,p_idempotency_key text,p_material_id text,p_transaction_date date,
  p_movement text,p_quantity numeric,p_party text,p_reference text,p_location text,p_remarks text
) returns text language plpgsql security definer set search_path=''
as $$
declare
  v_user uuid;
  v_material public.materials%rowtype;
  v_balance numeric;
  v_id text;
  v_tx_date date;
  v_prefix text;
  v_next integer;
  v_batch_id text;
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

  v_tx_date := coalesce(p_transaction_date, current_date);
  v_batch_id := '';
  if p_movement='Inward' then
    v_prefix := 'BIC-' || to_char(v_tx_date, 'YYMMDD') || '-';
    perform pg_advisory_xact_lock(hashtext(p_company_id::text || ':' || v_prefix));
    select coalesce(max(substring(batch_id from ('^' || v_prefix || '([0-9]+)$'))::integer), 0) + 1
    into v_next
    from public.material_transactions
    where company_id=p_company_id and batch_id like v_prefix || '%';
    v_batch_id := v_prefix || lpad(v_next::text, 3, '0');
  end if;

  insert into public.material_transactions(company_id,idempotency_key,material_id,transaction_date,movement,quantity,party,reference,location,remarks,batch_id,created_by)
  values(p_company_id,p_idempotency_key,p_material_id,v_tx_date,p_movement,p_quantity,coalesce(p_party,''),coalesce(p_reference,''),coalesce(p_location,''),coalesce(p_remarks,''),v_batch_id,v_user)
  returning id into v_id;
  return v_id;
end;
$$;

revoke all on function public.balvi_post_material_transaction(uuid,text,text,date,text,numeric,text,text,text,text) from public,anon;
grant execute on function public.balvi_post_material_transaction(uuid,text,text,date,text,numeric,text,text,text,text) to authenticated;

commit;
