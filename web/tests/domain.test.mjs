import assert from "node:assert/strict";
import test from "node:test";
import { acceptedQuantity,addCalendarMonths,assertSufficientStock,finishedBalance,materialBalance,nextRawMaterialBatchId } from "../lib/domain.ts";

test("production accepted quantity subtracts rejects",()=>{
  assert.equal(acceptedQuantity(120,5),115);
  assert.throws(()=>acceptedQuantity(8,9));
});

test("material ledger balances opening stock and inward/outward entries",()=>{
  assert.equal(materialBalance(10,[{movement:"Inward",quantity:6},{movement:"Outward",quantity:4}]),12);
});

test("finished inventory isolates owner balances",()=>{
  const ledger=[{direction:1,quantity:8,ownership:"Company",owner_party:""},{direction:1,quantity:5,ownership:"Customer",owner_party:"Acme"},{direction:-1,quantity:2,ownership:"Company",owner_party:""}];
  assert.equal(finishedBalance(ledger,"Company"),6);
  assert.equal(finishedBalance(ledger,"Customer","Acme"),5);
});

test("stock guards reject overdraw and allow exact-balance issue",()=>{
  assert.throws(()=>assertSufficientStock(3,4),/Insufficient stock/);
  assert.doesNotThrow(()=>assertSufficientStock(3,3));
});

test("calibration calendar due dates clamp month ends",()=>{
  assert.equal(addCalendarMonths("2026-01-31",1),"2026-02-28");
  assert.equal(addCalendarMonths("2024-02-29",12),"2025-02-28");
  assert.equal(addCalendarMonths("2026-11-30",3),"2027-02-28");
});

test("raw material batch IDs follow BIC-YYMMDD-001 format and reset daily",()=>{
  assert.equal(nextRawMaterialBatchId("2026-12-28",[]),"BIC-261228-001");
  assert.equal(nextRawMaterialBatchId("2026-12-28",["BIC-261228-001","BIC-261228-002"]),"BIC-261228-003");
  assert.equal(nextRawMaterialBatchId("2026-12-29",["BIC-261228-001","BIC-261228-002"]),"BIC-261229-001");
});

