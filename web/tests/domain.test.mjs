YªçŠx-®éÜj×¢ëiºÚ+Š§j[h‘éÜ¢éíã­S¢Ö¥¢ëiºÙbë5import assert from "node:assert/strict";
import test from "node:test";
import { acceptedQuantity,addCalendarMonths,assertSufficientStock,finishedBalance,materialBalance } from "../lib/domain.ts";

test("production accepted quantity subtracts rejects",()=>{
  assert.equal(acceptedQuantity(120,5),115);
  assert.throws(()=>acceptedQuantity(8,9));
});

test("material ledger baÛ]m¢G§²ÚîÆ­yØ()=>assertSufficientStock(3,4),/Insufficient stock/);
  assert.doesNotThrow(()=>assertSufficientStock(3,3));
});

test("calibration calendar due dates clamp month ends",()=>{
  assert.equal(addCalendarMonths("2026-01-31",1),"2026-02-28");
  assert.equal(addCalendarMonths("2024-02-29",12),"2025-02-28");
  assert.equal(addCalendarMonths("2026-11-30",3),"2027-02-28");
});
