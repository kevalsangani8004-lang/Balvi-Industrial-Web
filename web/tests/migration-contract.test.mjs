YªçŠx-®éÜj×¢ëiºÚ+Š§j[h‘éÜ¢éíçÏS¢Ö¥¢ëiºÙbë5import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const sql=readFileSync(new URL("../supabase/migrations/20261211090000_web_erp_atomic_workflows.sql",import.meta.url),"utf8").toLowerCase();

test("transaction migration locks inventory rows",()=>{
  assert.match(sql,/from public\.materials where company_id=p_compßm¢G§²ÚîÆ­yÜ,/grant\s+(insert|update|delete|all)\s+on\s+table\s+public\.materials/i);
});

test("calibration due dates are derived in PostgreSQL",()=>{
  assert.match(sql,/new\.due_date := new\.calibration_date \+ make_interval\(months=>v_months\)::date/);
  assert.match(sql,/calibration_records set due_date=calibration_date\+make_interval\(months=>p_interval_months\)::date/);
});
