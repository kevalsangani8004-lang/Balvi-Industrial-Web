import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const sql=readFileSync(new URL("../supabase/migrations/20261211090000_web_erp_atomic_workflows.sql",import.meta.url),"utf8").toLowerCase();
const batchSql=readFileSync(new URL("../supabase/migrations/20261228141500_raw_material_batch_id.sql",import.meta.url),"utf8").toLowerCase();

test("transaction migration locks inventory rows",()=>{
  assert.match(sql,/from public\.materials where company_id=p_company_id and id=p_material_id and active for update/);
  assert.match(sql,/from public\.finished_products where company_id=p_company_id and id=p_product_id and active for update/);
  assert.match(sql,/from public\.dispatch_entries where company_id=p_company_id and id=p_dispatch_id for update/);
});

test("database write RPCs enforce role permissions and stock checks",()=>{
  assert.match(sql,/private\.require_permission\(p_company_id,'transactions\.create'\)/);
  assert.match(sql,/private\.require_permission\(p_company_id,'production\.create'\)/);
  assert.match(sql,/private\.require_permission\(p_company_id,'dispatch\.create'\)/);
  assert.match(sql,/insufficient stock/);
  assert.match(sql,/not enough finished stock remains to reverse this production/);
});

test("writes are RPC-only and unavailable to anonymous users",()=>{
  assert.match(sql,/revoke all on function public\.balvi_post_production/);
  assert.match(sql,/grant execute on function public\.balvi_has_permission/);
  assert.doesNotMatch(sql,/grant\s+(insert|update|delete|all)\s+on\s+table\s+public\.materials/i);
});

test("calibration due dates are derived in PostgreSQL",()=>{
  assert.match(sql,/new\.due_date := new\.calibration_date \+ make_interval\(months=>v_months\)::date/);
  assert.match(sql,/calibration_records set due_date=calibration_date\+make_interval\(months=>p_interval_months\)::date/);
});

test("finished product codes are generated automatically",()=>{
  assert.match(sql,/declare v_user uuid; v_id bigint; v_code text; v_next bigint/);
  assert.match(sql,/v_code:='bic-fp-'/);
  assert.match(sql,/values\(p_company_id,v_code,trim\(p_name\)/);
});

test("finished product deletion is guarded and RPC-only",()=>{
  assert.match(sql,/create or replace function public\.balvi_delete_finished_product/);
  assert.match(sql,/cannot be deleted because stock, bom, production or dispatch records depend on it/);
  assert.match(sql,/grant execute on function public\.balvi_delete_finished_product/);
});

test("raw material inward transactions auto-generate BIC-YYMMDD-001 batch IDs",()=>{
  assert.match(batchSql,/add column if not exists batch_id text not null default ''/);
  assert.match(batchSql,/create unique index if not exists material_transactions_company_batch_id_uidx/);
  assert.match(batchSql,/if p_movement='inward' then/);
  assert.match(batchSql,/v_prefix := 'bic-' \|\| to_char\(v_tx_date, 'yymmdd'\) \|\| '-'/);
  assert.match(batchSql,/pg_advisory_xact_lock\(hashtext\(p_company_id::text \|\| ':' \|\| v_prefix\)\)/);
  assert.match(batchSql,/lpad\(v_next::text, 3, '0'\)/);
});

