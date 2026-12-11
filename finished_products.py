"""SQLite ledger and pywebview API for BALVI finished products."""
from __future__ import annotations

import json
import math
import re
import sqlite3
import threading
import uuid
from contextlib import contextmanager
from datetime import date, datetime
from pathlib import Path
from typing import Any


SCHEMA_VERSION = 2


class FinishedProductStore:
    """Persistent finished-goods ledger with atomic production consumption."""

    def __init__(self, path: str | Path):
        self.path = Path(path)
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self.lock = threading.RLock()
        self.db = sqlite3.connect(str(self.path), timeout=30, check_same_thread=False)
        self.db.row_factory = sqlite3.Row
        self.db.execute("PRAGMA foreign_keys=ON")
        self.db.execute("PRAGMA journal_mode=WAL")
        self.db.execute("PRAGMA busy_timeout=30000")
        self._migrate()

    def close(self) -> None:
        with self.lock:
            self.db.close()

    @contextmanager
    def transaction(self):
        with self.lock:
            self.db.execute("BEGIN IMMEDIATE")
            try:
                yield self.db
                self.db.commit()
            except Exception:
                self.db.rollback()
                raise

    def _migrate(self) -> None:
        with self.transaction() as db:
            db.executescript("""
            CREATE TABLE IF NOT EXISTS schema_version(version INTEGER NOT NULL);
            CREATE TABLE IF NOT EXISTS raw_materials(
              id TEXT PRIMARY KEY, code TEXT NOT NULL, name TEXT NOT NULL, unit TEXT NOT NULL,
              opening REAL NOT NULL DEFAULT 0 CHECK(opening>=0), ownership TEXT NOT NULL,
              party TEXT NOT NULL DEFAULT '', location TEXT NOT NULL DEFAULT '', active INTEGER NOT NULL DEFAULT 1,
              updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
            CREATE TABLE IF NOT EXISTS raw_material_transactions(
              id TEXT PRIMARY KEY, material_id TEXT NOT NULL REFERENCES raw_materials(id),
              tx_date TEXT NOT NULL, movement TEXT NOT NULL CHECK(movement IN ('Inward','Outward')),
              quantity REAL NOT NULL CHECK(quantity>0), ownership TEXT NOT NULL, party TEXT NOT NULL DEFAULT '',
              reference TEXT NOT NULL DEFAULT '', remarks TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
            CREATE INDEX IF NOT EXISTS ix_raw_tx_material ON raw_material_transactions(material_id,tx_date,id);
            CREATE TABLE IF NOT EXISTS finished_products(
              id INTEGER PRIMARY KEY, code TEXT NOT NULL UNIQUE, name TEXT NOT NULL, description TEXT NOT NULL DEFAULT '',
              category TEXT NOT NULL DEFAULT '', part_no TEXT NOT NULL DEFAULT '', revision TEXT NOT NULL DEFAULT '',
              material_grade TEXT NOT NULL DEFAULT '', dimensions TEXT NOT NULL DEFAULT '', unit TEXT NOT NULL,
              weight_per_piece REAL CHECK(weight_per_piece IS NULL OR weight_per_piece>=0),
              min_stock REAL NOT NULL DEFAULT 0 CHECK(min_stock>=0), location TEXT NOT NULL DEFAULT '',
              ownership TEXT NOT NULL CHECK(ownership IN ('Company','Customer')), owner_party TEXT NOT NULL DEFAULT '',
              active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)), remarks TEXT NOT NULL DEFAULT '',
              created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
            CREATE INDEX IF NOT EXISTS ix_fp_products_active ON finished_products(active,name);
            CREATE TABLE IF NOT EXISTS finished_bom(
              id INTEGER PRIMARY KEY, product_id INTEGER NOT NULL REFERENCES finished_products(id) ON DELETE CASCADE,
              raw_material_id TEXT NOT NULL REFERENCES raw_materials(id), quantity_per_unit REAL NOT NULL CHECK(quantity_per_unit>0),
              unit TEXT NOT NULL, UNIQUE(product_id,raw_material_id));
            CREATE TABLE IF NOT EXISTS production_entries(
              id INTEGER PRIMARY KEY, entry_no TEXT NOT NULL UNIQUE, idempotency_key TEXT NOT NULL UNIQUE,
              production_date TEXT NOT NULL, product_id INTEGER NOT NULL REFERENCES finished_products(id),
              quantity_produced REAL NOT NULL CHECK(quantity_produced>0), planned_quantity REAL NOT NULL DEFAULT 0 CHECK(planned_quantity>=0), rejected_quantity REAL NOT NULL CHECK(rejected_quantity>=0),
              accepted_quantity REAL NOT NULL CHECK(accepted_quantity>=0), unit TEXT NOT NULL,
              ownership TEXT NOT NULL CHECK(ownership IN ('Company','Customer')), owner_party TEXT NOT NULL DEFAULT '',
              order_ref TEXT NOT NULL DEFAULT '', customer TEXT NOT NULL DEFAULT '', department TEXT NOT NULL DEFAULT '',
              machine TEXT NOT NULL DEFAULT '', operator TEXT NOT NULL DEFAULT '', remarks TEXT NOT NULL DEFAULT '',
              reversed_at TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
              CHECK(rejected_quantity<=quantity_produced), CHECK(accepted_quantity=quantity_produced-rejected_quantity));
            CREATE INDEX IF NOT EXISTS ix_fp_production_date ON production_entries(production_date,product_id);
            CREATE TABLE IF NOT EXISTS dispatch_entries(
              id INTEGER PRIMARY KEY, dispatch_no TEXT NOT NULL UNIQUE, idempotency_key TEXT NOT NULL UNIQUE,
              dispatch_date TEXT NOT NULL, product_id INTEGER NOT NULL REFERENCES finished_products(id),
              quantity REAL NOT NULL CHECK(quantity>0), unit TEXT NOT NULL,
              ownership TEXT NOT NULL CHECK(ownership IN ('Company','Customer')), owner_party TEXT NOT NULL DEFAULT '',
              party TEXT NOT NULL, order_ref TEXT NOT NULL DEFAULT '', challan TEXT NOT NULL DEFAULT '',
              vehicle TEXT NOT NULL DEFAULT '', destination TEXT NOT NULL DEFAULT '', remarks TEXT NOT NULL DEFAULT '',
              authorized_by TEXT NOT NULL DEFAULT '', authorization_reason TEXT NOT NULL DEFAULT '',
              created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
            CREATE INDEX IF NOT EXISTS ix_fp_dispatch_date ON dispatch_entries(dispatch_date,product_id);
            CREATE TABLE IF NOT EXISTS finished_stock_transactions(
              id INTEGER PRIMARY KEY, tx_no TEXT NOT NULL UNIQUE, tx_date TEXT NOT NULL,
              product_id INTEGER NOT NULL REFERENCES finished_products(id), tx_type TEXT NOT NULL,
              direction INTEGER NOT NULL CHECK(direction IN (-1,0,1)), quantity REAL NOT NULL CHECK(quantity>0), unit TEXT NOT NULL,
              ownership TEXT NOT NULL CHECK(ownership IN ('Company','Customer')), owner_party TEXT NOT NULL DEFAULT '',
              party TEXT NOT NULL DEFAULT '', reference TEXT NOT NULL DEFAULT '', source TEXT NOT NULL DEFAULT '',
              remarks TEXT NOT NULL DEFAULT '', idempotency_key TEXT NOT NULL UNIQUE,
              production_id INTEGER REFERENCES production_entries(id), dispatch_id INTEGER REFERENCES dispatch_entries(id),
              reverses_transaction_id INTEGER REFERENCES finished_stock_transactions(id),
              authorized_by TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
            CREATE INDEX IF NOT EXISTS ix_fp_stock_product_date ON finished_stock_transactions(product_id,tx_date,id);
            CREATE INDEX IF NOT EXISTS ix_fp_stock_party ON finished_stock_transactions(party,tx_date);
            CREATE TABLE IF NOT EXISTS raw_consumptions(
              id INTEGER PRIMARY KEY, production_id INTEGER NOT NULL REFERENCES production_entries(id) ON DELETE CASCADE,
              material_id TEXT NOT NULL REFERENCES raw_materials(id), raw_transaction_id TEXT NOT NULL UNIQUE REFERENCES raw_material_transactions(id),
              quantity REAL NOT NULL CHECK(quantity>0), unit TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS raw_material_adjustments(
              id TEXT PRIMARY KEY REFERENCES raw_material_transactions(id), acknowledged INTEGER NOT NULL DEFAULT 0 CHECK(acknowledged IN (0,1)));
            """)
            row = db.execute("SELECT version FROM schema_version LIMIT 1").fetchone()
            if row is None:
                db.execute("INSERT INTO schema_version(version) VALUES(?)", (SCHEMA_VERSION,))
            elif row[0] < 2:
                # Version 2 adds an optional planned order quantity for completion reporting.
                cols={r[1] for r in db.execute("PRAGMA table_info(production_entries)")}
                if "planned_quantity" not in cols:
                    db.execute("ALTER TABLE production_entries ADD COLUMN planned_quantity REAL NOT NULL DEFAULT 0 CHECK(planned_quantity>=0)")
                db.execute("UPDATE schema_version SET version=2")
                row=(2,)
            elif row[0] < SCHEMA_VERSION:
                db.execute("UPDATE schema_version SET version=?", (SCHEMA_VERSION,))
            elif row[0] > SCHEMA_VERSION:
                raise RuntimeError("Finished product database was created by a newer application version.")

    @staticmethod
    def _text(v: Any) -> str:
        return str(v or "").strip()

    @staticmethod
    def _quantity(v: Any, label: str, *, allow_zero: bool = False) -> float:
        try:
            n = float(v)
        except (TypeError, ValueError):
            raise ValueError(f"{label} must be a number.")
        if not math.isfinite(n) or (n < 0 if allow_zero else n <= 0):
            raise ValueError(f"{label} must be {'zero or greater' if allow_zero else 'greater than zero'}.")
        return n

    @staticmethod
    def _date(v: Any, label: str) -> str:
        try:
            return date.fromisoformat(str(v)).isoformat()
        except (TypeError, ValueError):
            raise ValueError(f"{label} must be a valid date.")

    @staticmethod
    def _owner(v: Any) -> str:
        return "Customer" if "customer" in str(v or "").lower() else "Company"

    @staticmethod
    def _next_code(db: sqlite3.Connection, table: str, col: str, prefix: str) -> str:
        rows = db.execute(f"SELECT {col} FROM {table} WHERE {col} LIKE ?", (prefix + "%",)).fetchall()
        nums = [int(m.group(1)) for row in rows if (m := re.fullmatch(re.escape(prefix) + r"(\d+)", str(row[0])))]
        return prefix + str(max(nums, default=0) + 1).zfill(6)

    def sync_raw_materials(self, materials: list[dict], transactions: list[dict]) -> None:
        if not isinstance(materials, list) or not isinstance(transactions, list):
            raise ValueError("Raw material inventory snapshot is invalid.")
        with self.transaction() as db:
            db.execute("UPDATE raw_materials SET active=0")
            for m in materials:
                mid = self._text(m.get("id"))
                if not mid:
                    continue
                name = self._text(m.get("name")) or self._text(m.get("code")) or "Material"
                unit = self._text(m.get("unit")) or "PCS"
                owner = self._owner(m.get("owner"))
                opening = self._quantity(m.get("opening", 0) or 0, "Material opening balance", allow_zero=True)
                db.execute("""INSERT INTO raw_materials(id,code,name,unit,opening,ownership,party,location,active,updated_at)
                  VALUES(?,?,?,?,?,?,?,?,1,CURRENT_TIMESTAMP) ON CONFLICT(id) DO UPDATE SET
                  code=excluded.code,name=excluded.name,unit=excluded.unit,opening=excluded.opening,
                  ownership=excluded.ownership,party=excluded.party,location=excluded.location,active=1,updated_at=CURRENT_TIMESTAMP""",
                  (mid, self._text(m.get("code")) or mid, name, unit, opening, owner, self._text(m.get("party")), self._text(m.get("location"))))
            known = {self._text(m.get("id")): m for m in materials if self._text(m.get("id"))}
            present_local_ids={"LOCAL-"+(self._text(t.get("id")) or "") for t in transactions if self._text(t.get("id"))}
            for old in db.execute("SELECT id FROM raw_material_transactions WHERE id LIKE 'LOCAL-%'").fetchall():
                if old["id"] not in present_local_ids:
                    db.execute("DELETE FROM raw_material_transactions WHERE id=?",(old["id"],))
            for t in transactions:
                mid = self._text(t.get("materialId"))
                if mid not in known:
                    continue
                movement = self._text(t.get("type"))
                if movement not in ("Inward", "Outward"):
                    continue
                qty = self._quantity(t.get("qty"), "Material transaction quantity")
                tid = self._text(t.get("id")) or uuid.uuid4().hex
                source_id = tid if tid.startswith("FP-RAW-") else "LOCAL-" + tid
                raw = known[mid]
                db.execute("""INSERT INTO raw_material_transactions(id,material_id,tx_date,movement,quantity,ownership,party,reference,remarks)
                  VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET material_id=excluded.material_id,
                  tx_date=excluded.tx_date,movement=excluded.movement,quantity=excluded.quantity,
                  ownership=excluded.ownership,party=excluded.party,reference=excluded.reference,remarks=excluded.remarks""",
                  (source_id, mid, self._date(t.get("date") or date.today().isoformat(), "Material transaction date"), movement, qty,
                   self._owner(raw.get("owner")), self._text(t.get("party")) or self._text(raw.get("party")),
                   self._text(t.get("ref")), self._text(t.get("remarks"))))

    def save_product(self, data: dict, components: list[dict] | None = None) -> dict:
        name = self._text(data.get("name"))
        unit = self._text(data.get("unit"))
        if unit.lower() == "other":
            unit = self._text(data.get("customUnit"))
        if not name or not unit:
            raise ValueError("Product name and unit are required.")
        ownership = self._owner(data.get("ownership"))
        owner_party = self._text(data.get("ownerParty")) if ownership == "Customer" else ""
        if ownership == "Customer" and not owner_party:
            raise ValueError("Enter the customer or party that owns this product.")
        min_stock = self._quantity(data.get("minStock", 0) or 0, "Minimum stock", allow_zero=True)
        weight = None if data.get("weightPerPiece") in (None, "") else self._quantity(data["weightPerPiece"], "Standard weight per piece", allow_zero=True)
        clean = {k: self._text(data.get(k)) for k in ("description", "category", "partNo", "revision", "materialGrade", "dimensions", "location", "remarks")}
        with self.transaction() as db:
            pid = data.get("id")
            if pid:
                if not db.execute("SELECT id FROM finished_products WHERE id=?", (int(pid),)).fetchone():
                    raise ValueError("Finished product was not found.")
                db.execute("""UPDATE finished_products SET name=?,description=?,category=?,part_no=?,revision=?,material_grade=?,dimensions=?,unit=?,
                  weight_per_piece=?,min_stock=?,location=?,ownership=?,owner_party=?,active=?,remarks=?,updated_at=CURRENT_TIMESTAMP WHERE id=?""",
                  (name,clean["description"],clean["category"],clean["partNo"],clean["revision"],clean["materialGrade"],clean["dimensions"],unit,
                   weight,min_stock,clean["location"],ownership,owner_party,int(bool(data.get("active", True))),clean["remarks"],int(pid)))
            else:
                code = self._next_code(db,"finished_products","code","BIC-FP-")
                cur = db.execute("""INSERT INTO finished_products(code,name,description,category,part_no,revision,material_grade,dimensions,unit,weight_per_piece,min_stock,location,ownership,owner_party,active,remarks)
                  VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
                  (code,name,clean["description"],clean["category"],clean["partNo"],clean["revision"],clean["materialGrade"],clean["dimensions"],unit,
                   weight,min_stock,clean["location"],ownership,owner_party,int(bool(data.get("active", True))),clean["remarks"]))
                pid = cur.lastrowid
            if components is not None:
                db.execute("DELETE FROM finished_bom WHERE product_id=?", (int(pid),))
                used = set()
                for c in components:
                    mid = self._text(c.get("materialId"))
                    qty = self._quantity(c.get("quantityPerUnit"), "BOM component quantity")
                    if not mid or mid in used:
                        raise ValueError("Each raw material can appear only once in a product BOM.")
                    used.add(mid)
                    material = db.execute("SELECT unit FROM raw_materials WHERE id=? AND active=1", (mid,)).fetchone()
                    if not material:
                        raise ValueError("A BOM raw material is not present in the current materials master.")
                    db.execute("INSERT INTO finished_bom(product_id,raw_material_id,quantity_per_unit,unit) VALUES(?,?,?,?)",
                               (int(pid),mid,qty,self._text(c.get("unit")) or material["unit"]))
            row = db.execute("SELECT * FROM finished_products WHERE id=?", (int(pid),)).fetchone()
            return dict(row)

    def set_product_active(self, product_id: int, active: bool) -> None:
        with self.transaction() as db:
            cur = db.execute("UPDATE finished_products SET active=?,updated_at=CURRENT_TIMESTAMP WHERE id=?", (int(bool(active)),int(product_id)))
            if not cur.rowcount:
                raise ValueError("Finished product was not found.")

    def _balance(self, db: sqlite3.Connection, product_id: int, owner: str | None = None, owner_party: str | None = None) -> float:
        sql = "SELECT COALESCE(SUM(direction*quantity),0) FROM finished_stock_transactions WHERE product_id=?"
        args: list[Any] = [product_id]
        if owner:
            sql += " AND ownership=?"; args.append(owner)
        if owner_party is not None:
            sql += " AND owner_party=?"; args.append(owner_party)
        return float(db.execute(sql,args).fetchone()[0])

    def _raw_balance(self, db: sqlite3.Connection, material_id: str) -> float:
        m = db.execute("SELECT opening,ownership,party FROM raw_materials WHERE id=? AND active=1", (material_id,)).fetchone()
        if not m:
            raise ValueError("Selected raw material no longer exists in Materials Master.")
        movements = db.execute("""SELECT COALESCE(SUM(CASE movement WHEN 'Inward' THEN quantity ELSE -quantity END),0)
          FROM raw_material_transactions WHERE material_id=? AND ownership=?""",(material_id,m["ownership"])).fetchone()[0]
        return float(m["opening"] or 0) + float(movements or 0)

    @staticmethod
    def _insert_stock(db: sqlite3.Connection, *, tx_no: str, tx_date: str, product_id: int, tx_type: str,
                      direction: int, quantity: float, unit: str, ownership: str, owner_party: str = "",
                      party: str = "", reference: str = "", source: str = "", remarks: str = "",
                      idempotency_key: str, production_id: int | None = None, dispatch_id: int | None = None,
                      reverses_id: int | None = None, authorized_by: str = "") -> int:
        cur = db.execute("""INSERT INTO finished_stock_transactions(tx_no,tx_date,product_id,tx_type,direction,quantity,unit,ownership,owner_party,party,reference,source,remarks,idempotency_key,production_id,dispatch_id,reverses_transaction_id,authorized_by)
          VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
          (tx_no,tx_date,product_id,tx_type,direction,quantity,unit,ownership,owner_party,party,reference,source,remarks,idempotency_key,production_id,dispatch_id,reverses_id,authorized_by))
        return int(cur.lastrowid)

    def _raw_adjustment(self, db: sqlite3.Connection, material_id: str, quantity: float, movement: str,
                        reference: str, remarks: str, owner: str, party: str, tx_date: str | None = None) -> dict:
        aid = "FP-RAW-" + uuid.uuid4().hex
        material = db.execute("SELECT unit FROM raw_materials WHERE id=?",(material_id,)).fetchone()
        if not material:
            raise ValueError("Selected raw material is not present in the material ledger.")
        tx_date=tx_date or date.today().isoformat()
        db.execute("INSERT INTO raw_material_transactions(id,material_id,tx_date,movement,quantity,ownership,party,reference,remarks) VALUES(?,?,?,?,?,?,?,?,?)",
                   (aid,material_id,tx_date,movement,quantity,owner,party,reference,remarks))
        db.execute("INSERT INTO raw_material_adjustments(id,acknowledged) VALUES(?,0)",(aid,))
        return {"id":aid,"materialId":material_id,"date":tx_date,"type":movement,"qty":quantity,
                "party":party,"ref":reference,"location":"","remarks":remarks,"source":"FinishedProduct"}

    def post_production(self, data: dict) -> dict:
        key = self._text(data.get("idempotencyKey"))
        if not key:
            raise ValueError("Production request key is missing. Please retry the entry.")
        qty = self._quantity(data.get("quantityProduced"), "Quantity produced")
        rejected = self._quantity(data.get("rejectedQuantity",0) or 0,"Rejected quantity",allow_zero=True)
        if rejected > qty:
            raise ValueError("Rejected quantity cannot exceed quantity produced.")
        accepted = qty - rejected
        planned=self._quantity(data.get("plannedQuantity",0) or 0,"Planned order quantity",allow_zero=True)
        prod_date = self._date(data.get("date"),"Production date")
        with self.transaction() as db:
            prior = db.execute("SELECT * FROM production_entries WHERE idempotency_key=?",(key,)).fetchone()
            if prior:
                return self._production_result(db,prior)
            product = db.execute("SELECT * FROM finished_products WHERE id=? AND active=1",(int(data.get("productId") or 0),)).fetchone()
            if not product:
                raise ValueError("Select an active finished product.")
            if self._text(data.get("unit")) and self._text(data["unit"]) != product["unit"]:
                raise ValueError("Production unit must match the finished product unit.")
            owner = self._owner(data.get("ownership") or product["ownership"])
            owner_party = self._text(data.get("ownerParty") if "ownerParty" in data else product["owner_party"]) if owner == "Customer" else ""
            if owner == "Customer" and not owner_party:
                raise ValueError("Enter the customer who owns this finished stock.")
            entry_no = self._next_code(db,"production_entries","entry_no","BIC-FPP-")
            cur = db.execute("""INSERT INTO production_entries(entry_no,idempotency_key,production_date,product_id,quantity_produced,planned_quantity,rejected_quantity,accepted_quantity,unit,ownership,owner_party,order_ref,customer,department,machine,operator,remarks)
              VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
              (entry_no,key,prod_date,product["id"],qty,planned,rejected,accepted,product["unit"],owner,owner_party,
               self._text(data.get("orderRef")),self._text(data.get("customer")),self._text(data.get("department")),
               self._text(data.get("machine")),self._text(data.get("operator")),self._text(data.get("remarks"))))
            production_id = int(cur.lastrowid)
            if accepted > 0:
                self._insert_stock(db,tx_no=entry_no,tx_date=prod_date,product_id=product["id"],tx_type="Production",direction=1,
                  quantity=accepted,unit=product["unit"],ownership=owner,owner_party=owner_party,party=self._text(data.get("customer")),
                  reference=self._text(data.get("orderRef")),source="Production completion",remarks=self._text(data.get("remarks")),
                  idempotency_key="PRODUCTION:"+key,production_id=production_id)
            consumptions = data.get("consumptions") or []
            if data.get("useBOM"):
                consumptions = [dict(materialId=r["raw_material_id"],quantity=float(r["quantity_per_unit"])*qty,unit=r["unit"])
                                for r in db.execute("SELECT * FROM finished_bom WHERE product_id=? ORDER BY id",(product["id"],)).fetchall()]
            seen: set[str] = set()
            adjustments=[]
            for c in consumptions:
                mid=self._text(c.get("materialId")); use_qty=self._quantity(c.get("quantity"),"Raw material consumed")
                if not mid or mid in seen:
                    raise ValueError("Choose each raw material only once for a production entry.")
                seen.add(mid)
                raw=db.execute("SELECT * FROM raw_materials WHERE id=? AND active=1",(mid,)).fetchone()
                if not raw:
                    raise ValueError("A consumed raw material is not in the active Materials Master.")
                if self._text(c.get("unit")) and self._text(c["unit"]) != raw["unit"]:
                    raise ValueError(f"Consumption unit for {raw['name']} must be {raw['unit']}.")
                available=self._raw_balance(db,mid)
                if use_qty > available + 1e-9:
                    raise ValueError(f"Insufficient raw material stock for {raw['name']}: available {available:g} {raw['unit']}.")
                adjustment=self._raw_adjustment(db,mid,use_qty,"Outward",entry_no,"Consumed for finished production",raw["ownership"],raw["party"],prod_date)
                raw_tx_id=adjustment["id"]
                db.execute("INSERT INTO raw_consumptions(production_id,material_id,raw_transaction_id,quantity,unit) VALUES(?,?,?,?,?)",
                           (production_id,mid,raw_tx_id,use_qty,raw["unit"]))
                adjustments.append(adjustment)
            return {"entryNo":entry_no,"productId":product["id"],"acceptedQuantity":accepted,
                    "rejectedQuantity":rejected,"adjustments":adjustments,"duplicate":False}

    def _production_result(self, db: sqlite3.Connection, row: sqlite3.Row) -> dict:
        adjustments=[]
        for r in db.execute("""SELECT rt.* FROM raw_consumptions rc JOIN raw_material_transactions rt ON rt.id=rc.raw_transaction_id
          WHERE rc.production_id=? ORDER BY rc.id""",(row["id"],)):
            adjustments.append({"id":r["id"],"materialId":r["material_id"],"date":r["tx_date"],"type":r["movement"],"qty":r["quantity"],
                                "party":r["party"],"ref":r["reference"],"location":"","remarks":r["remarks"],"source":"FinishedProduct"})
        return {"entryNo":row["entry_no"],"productId":row["product_id"],"acceptedQuantity":row["accepted_quantity"],
                "rejectedQuantity":row["rejected_quantity"],"adjustments":adjustments,"duplicate":True}

    def post_inward(self, data: dict) -> dict:
        key=self._text(data.get("idempotencyKey")); qty=self._quantity(data.get("quantity"),"Inward quantity")
        tx_date=self._date(data.get("date"),"Inward date")
        if not key: raise ValueError("Inward request key is missing.")
        kind=self._text(data.get("source"))
        if kind not in ("External Purchase","Customer Return","Stock Adjustment","Opening Balance"):
            raise ValueError("Choose Purchase, Customer Return, Opening Balance or Stock Adjustment as the inward source.")
        with self.transaction() as db:
            old=db.execute("SELECT * FROM finished_stock_transactions WHERE idempotency_key=?",(key,)).fetchone()
            if old: return {"transactionNo":old["tx_no"],"duplicate":True}
            p=db.execute("SELECT * FROM finished_products WHERE id=? AND active=1",(int(data.get("productId") or 0),)).fetchone()
            if not p: raise ValueError("Select an active finished product.")
            if self._text(data.get("unit")) and self._text(data["unit"])!=p["unit"]: raise ValueError("Inward unit must match the product unit.")
            owner=self._owner(data.get("ownership") or p["ownership"])
            owner_party=self._text(data.get("ownerParty") if "ownerParty" in data else p["owner_party"]) if owner=="Customer" else ""
            party=self._text(data.get("party"))
            authorized=bool(data.get("authorized")); auth_by=self._text(data.get("authorizedBy")); reason=self._text(data.get("authorizationReason"))
            if kind in ("Stock Adjustment","Opening Balance") and (not authorized or not auth_by or not reason):
                raise ValueError("Opening balances and stock adjustments need an authorised approver and reason.")
            if owner=="Customer" and kind=="Customer Return" and party and party!=owner_party and not (authorized and auth_by and reason):
                raise ValueError("Customer-owned stock can only be returned by its owner unless an authorised exception is recorded.")
            no=self._next_code(db,"finished_stock_transactions","tx_no","BIC-FPI-")
            self._insert_stock(db,tx_no=no,tx_date=tx_date,product_id=p["id"],tx_type={"External Purchase":"Purchase","Customer Return":"Customer Return","Stock Adjustment":"Adjustment","Opening Balance":"Adjustment"}[kind],
              direction=1,quantity=qty,unit=p["unit"],ownership=owner,owner_party=owner_party,party=party,reference=self._text(data.get("reference")),source=kind,
              remarks=self._text(data.get("remarks")),idempotency_key=key,authorized_by=auth_by)
            return {"transactionNo":no,"duplicate":False}

    def post_dispatch(self, data: dict) -> dict:
        key=self._text(data.get("idempotencyKey")); qty=self._quantity(data.get("quantity"),"Dispatch quantity")
        tx_date=self._date(data.get("date"),"Dispatch date")
        if not key: raise ValueError("Dispatch request key is missing.")
        with self.transaction() as db:
            old=db.execute("SELECT * FROM dispatch_entries WHERE idempotency_key=?",(key,)).fetchone()
            if old: return {"dispatchNo":old["dispatch_no"],"duplicate":True}
            p=db.execute("SELECT * FROM finished_products WHERE id=? AND active=1",(int(data.get("productId") or 0),)).fetchone()
            if not p: raise ValueError("Select an active finished product.")
            if self._text(data.get("unit")) and self._text(data["unit"])!=p["unit"]: raise ValueError("Dispatch unit must match the product unit.")
            owner=self._owner(data.get("ownership") or p["ownership"])
            owner_party=self._text(data.get("ownerParty") if "ownerParty" in data else p["owner_party"]) if owner=="Customer" else ""
            party=self._text(data.get("party")); authorized=bool(data.get("authorized")); auth_by=self._text(data.get("authorizedBy")); auth_reason=self._text(data.get("authorizationReason"))
            if not party: raise ValueError("Enter the receiving customer or party.")
            if owner=="Customer" and party!=owner_party and not (authorized and auth_by and auth_reason):
                raise ValueError("This is customer-owned stock. Dispatch to a different party requires an approver and recorded authorisation reason.")
            available=self._balance(db,p["id"],owner,owner_party)
            if qty>available+1e-9: raise ValueError(f"Dispatch exceeds available stock ({available:g} {p['unit']} available for this owner).")
            no=self._next_code(db,"dispatch_entries","dispatch_no","BIC-FPD-")
            cur=db.execute("""INSERT INTO dispatch_entries(dispatch_no,idempotency_key,dispatch_date,product_id,quantity,unit,ownership,owner_party,party,order_ref,challan,vehicle,destination,remarks,authorized_by,authorization_reason)
              VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
              (no,key,tx_date,p["id"],qty,p["unit"],owner,owner_party,party,self._text(data.get("orderRef")),self._text(data.get("challan")),
               self._text(data.get("vehicle")),self._text(data.get("destination")),self._text(data.get("remarks")),auth_by,auth_reason))
            did=int(cur.lastrowid)
            self._insert_stock(db,tx_no=no,tx_date=tx_date,product_id=p["id"],tx_type="Dispatch",direction=-1,quantity=qty,unit=p["unit"],
              ownership=owner,owner_party=owner_party,party=party,reference=self._text(data.get("orderRef")) or self._text(data.get("challan")),source="Finished goods dispatch",
              remarks=self._text(data.get("remarks")),idempotency_key="DISPATCH:"+key,dispatch_id=did,authorized_by=auth_by)
            return {"dispatchNo":no,"duplicate":False}

    def reverse_transaction(self, tx_no: str, reason: str, approved_by: str) -> dict:
        reason=self._text(reason); approved_by=self._text(approved_by)
        if not reason or not approved_by: raise ValueError("Enter the correction reason and approver.")
        with self.transaction() as db:
            original=db.execute("SELECT * FROM finished_stock_transactions WHERE tx_no=?",(self._text(tx_no),)).fetchone()
            if not original:
                production=db.execute("SELECT * FROM production_entries WHERE entry_no=?",(self._text(tx_no),)).fetchone()
                if production and float(production["accepted_quantity"])==0:
                    if production["reversed_at"]: raise ValueError("This production entry has already been reversed.")
                    db.execute("UPDATE production_entries SET reversed_at=CURRENT_TIMESTAMP WHERE id=?",(production["id"],))
                    return {"transactionNo":"","adjustments":[],"productionEntry":production["entry_no"]}
                raise ValueError("Transaction was not found.")
            existing=db.execute("SELECT tx_no FROM finished_stock_transactions WHERE reverses_transaction_id=?",(original["id"],)).fetchone()
            if existing: raise ValueError("This transaction has already been reversed as "+existing["tx_no"]+".")
            reverse_direction=-original["direction"]
            current=self._balance(db,original["product_id"],original["ownership"],original["owner_party"])
            if reverse_direction<0 and original["quantity"]>current+1e-9:
                raise ValueError("The remaining product stock is too low to reverse this inward transaction. Reverse later dispatches first.")
            no=self._next_code(db,"finished_stock_transactions","tx_no","BIC-FPR-")
            self._insert_stock(db,tx_no=no,tx_date=date.today().isoformat(),product_id=original["product_id"],tx_type="Reversal",direction=reverse_direction,
              quantity=original["quantity"],unit=original["unit"],ownership=original["ownership"],owner_party=original["owner_party"],party=original["party"],
              reference=original["tx_no"],source="Authorised correction/reversal",remarks=reason,idempotency_key="REVERSAL:"+str(original["id"]),
              reverses_id=original["id"],authorized_by=approved_by)
            adjustments=[]
            if original["production_id"]:
                db.execute("UPDATE production_entries SET reversed_at=CURRENT_TIMESTAMP WHERE id=?",(original["production_id"],))
                for c in db.execute("""SELECT rc.*,rm.ownership,rm.party FROM raw_consumptions rc JOIN raw_materials rm ON rm.id=rc.material_id WHERE rc.production_id=?""",(original["production_id"],)):
                    adjustments.append(self._raw_adjustment(db,c["material_id"],c["quantity"],"Inward",no,"Returned raw material after production reversal: "+reason,c["ownership"],c["party"]))
            return {"transactionNo":no,"adjustments":adjustments}

    def acknowledge_raw_adjustments(self, ids: list[str]) -> None:
        with self.transaction() as db:
            for aid in ids:
                db.execute("UPDATE raw_material_adjustments SET acknowledged=1 WHERE id=?",(self._text(aid),))

    def pending_raw_adjustments(self) -> list[dict]:
        with self.lock:
            rows=self.db.execute("""SELECT rt.* FROM raw_material_adjustments a JOIN raw_material_transactions rt ON rt.id=a.id
              WHERE a.acknowledged=0 ORDER BY rt.rowid""").fetchall()
            return [{"id":r["id"],"materialId":r["material_id"],"date":r["tx_date"],"type":r["movement"],"qty":r["quantity"],
                     "party":r["party"],"ref":r["reference"],"location":"","remarks":r["remarks"],"source":"FinishedProduct"} for r in rows]

    def products(self, search: str = "", include_inactive: bool = True) -> list[dict]:
        q="%"+self._text(search).lower()+"%"
        with self.lock:
            sql="SELECT * FROM finished_products WHERE (? OR active=1) AND (lower(code) LIKE ? OR lower(name) LIKE ? OR lower(part_no) LIKE ? OR lower(category) LIKE ?) ORDER BY active DESC,name,code"
            rows=self.db.execute(sql,(int(include_inactive),q,q,q,q)).fetchall()
            result=[]
            for r in rows:
                item=dict(r)
                item["components"]=[dict(c) for c in self.db.execute("""SELECT b.raw_material_id AS materialId,r.code,r.name,b.quantity_per_unit AS quantityPerUnit,b.unit
                  FROM finished_bom b JOIN raw_materials r ON r.id=b.raw_material_id WHERE b.product_id=? ORDER BY b.id""",(r["id"],)).fetchall()]
                item["availableStock"]=self._balance(self.db,r["id"])
                metrics=self.db.execute("""SELECT
                  COALESCE(SUM(CASE WHEN tx_type='Adjustment' AND source='Opening Balance' AND direction=1 THEN quantity ELSE 0 END),0) AS opening,
                  COALESCE(SUM(CASE WHEN tx_type='Production' AND direction=1 THEN quantity ELSE 0 END),0) AS production,
                  COALESCE(SUM(CASE WHEN tx_type IN ('Purchase','Customer Return','Adjustment') AND direction=1 AND source<>'Opening Balance' THEN quantity ELSE 0 END),0) AS inward,
                  COALESCE(SUM(CASE WHEN tx_type='Dispatch' AND direction=-1 THEN quantity ELSE 0 END),0) AS outward
                  FROM finished_stock_transactions WHERE product_id=?""",(r["id"],)).fetchone()
                item.update({"openingBalance":float(metrics["opening"]),"totalAcceptedProduction":float(metrics["production"]),
                             "totalInward":float(metrics["inward"]),"totalOutward":float(metrics["outward"]),
                             "rejectedQuantity":float(self.db.execute("SELECT COALESCE(SUM(rejected_quantity),0) FROM production_entries WHERE product_id=?",(r["id"],)).fetchone()[0])})
                item["ownerBalances"]=[dict(x) for x in self.db.execute("""SELECT ownership,owner_party,COALESCE(SUM(direction*quantity),0) AS quantity
                  FROM finished_stock_transactions WHERE product_id=? GROUP BY ownership,owner_party ORDER BY ownership,owner_party""",(r["id"],)).fetchall()]
                item["stockStatus"]="Out of Stock" if item["availableStock"]<=0 else "Low Stock" if item["availableStock"]<=item["min_stock"] else "In Stock"
                result.append(item)
            return result

    def owner_balance(self, product_id: int, ownership: str, owner_party: str = "") -> float:
        owner=self._owner(ownership)
        with self.lock:
            return self._balance(self.db,int(product_id),owner,self._text(owner_party) if owner=="Customer" else "")

    def stock(self, search: str = "", status: str = "") -> list[dict]:
        rows=self.products(search)
        return [r for r in rows if not status or r["stockStatus"]==status]

    def summary(self, start: str = "", end: str = "") -> dict:
        if start: self._date(start,"Start date")
        if end: self._date(end,"End date")
        date_sql=" AND tx_date>=?" if start else ""
        end_sql=" AND tx_date<=?" if end else ""
        args=([start] if start else [])+([end] if end else [])
        prod_sql=" WHERE production_date>=?" if start else " WHERE 1=1"
        prod_args=[start] if start else []
        if end: prod_sql+=" AND production_date<=?"; prod_args.append(end)
        with self.lock:
            db=self.db
            products=db.execute("SELECT COUNT(*) FROM finished_products WHERE active=1").fetchone()[0]
            active_products=[p for p in self.products() if p["active"]]
            low=sum(1 for p in active_products if p["stockStatus"]=="Low Stock")
            out=sum(1 for p in active_products if p["stockStatus"]=="Out of Stock")
            pr=db.execute(f"SELECT COALESCE(SUM(accepted_quantity),0),COALESCE(SUM(rejected_quantity),0) FROM production_entries{prod_sql}",prod_args).fetchone()
            dispatched=db.execute("SELECT COALESCE(SUM(quantity),0) FROM dispatch_entries WHERE 1=1"+ (" AND dispatch_date>=?" if start else "")+(" AND dispatch_date<=?" if end else ""),args).fetchone()[0]
            return {"productCount":int(products),"acceptedProduction":float(pr[0]),"rejectedQuantity":float(pr[1]),
                    "dispatched":float(dispatched),"lowStock":low,"outOfStock":out}

    def history(self, product_id: int, *, start: str = "", end: str = "", party: str = "", order: str = "", tx_type: str = "") -> list[dict]:
        if start: self._date(start,"Start date")
        if end: self._date(end,"End date")
        with self.lock:
            product=self.db.execute("SELECT unit FROM finished_products WHERE id=?",(int(product_id),)).fetchone()
            if not product: return []
            txs=[dict(r) for r in self.db.execute("SELECT * FROM finished_stock_transactions WHERE product_id=? ORDER BY tx_date,created_at,id",(int(product_id),)).fetchall()]
            prods={r["id"]:dict(r) for r in self.db.execute("SELECT * FROM production_entries WHERE product_id=?",(int(product_id),)).fetchall()}
            dispatches={r["id"]:dict(r) for r in self.db.execute("SELECT * FROM dispatch_entries WHERE product_id=?",(int(product_id),)).fetchall()}
            seen_prod=set(); running={}; out=[]
            for tx in txs:
                lot=(tx["ownership"],tx["owner_party"])
                running[lot]=running.get(lot,0)+tx["direction"]*tx["quantity"]
                p=prods.get(tx["production_id"]); d=dispatches.get(tx["dispatch_id"])
                if p: seen_prod.add(p["id"])
                item={"date":tx["tx_date"],"transactionNo":tx["tx_no"],"type":tx["tx_type"],"productionQuantity":p["quantity_produced"] if p else 0,
                      "acceptedQuantity":p["accepted_quantity"] if p else (tx["quantity"] if tx["tx_type"]=="Production" else 0),
                      "inwardQuantity":tx["quantity"] if tx["direction"]>0 else 0,"outwardQuantity":tx["quantity"] if tx["direction"]<0 else 0,
                      "rejectedQuantity":p["rejected_quantity"] if p else 0,"quantity":tx["quantity"],"unit":tx["unit"],
                      "runningBalance":running[lot],"ownership":tx["ownership"],"ownerParty":tx["owner_party"],"party":tx["party"],
                      "orderRef":(p["order_ref"] if p else d["order_ref"] if d else tx["reference"]),"remarks":tx["remarks"],"reference":tx["reference"],"reversed":False}
                if self.db.execute("SELECT 1 FROM finished_stock_transactions WHERE reverses_transaction_id=?",(tx["id"],)).fetchone(): item["reversed"]=True
                if (start and item["date"]<start) or (end and item["date"]>end): continue
                if party and party.lower() not in (item["party"]+" "+item["ownerParty"]).lower(): continue
                if order and order.lower() not in (item["orderRef"]+" "+item["reference"]).lower(): continue
                if tx_type and item["type"]!=tx_type: continue
                out.append(item)
            for p in prods.values():
                if p["id"] in seen_prod or p["accepted_quantity"]>0: continue
                prior=self.db.execute("""SELECT COALESCE(SUM(direction*quantity),0) FROM finished_stock_transactions
                  WHERE product_id=? AND ownership=? AND owner_party=? AND
                  (tx_date<? OR (tx_date=? AND created_at<=?))""",
                  (int(product_id),p["ownership"],p["owner_party"],p["production_date"],p["production_date"],p["created_at"])).fetchone()[0]
                item={"date":p["production_date"],"transactionNo":p["entry_no"],"type":"Production (Rejected)","productionQuantity":p["quantity_produced"],
                      "acceptedQuantity":0,"inwardQuantity":0,"outwardQuantity":0,"rejectedQuantity":p["rejected_quantity"],"quantity":0,"unit":p["unit"],
                      "runningBalance":float(prior or 0),"ownership":p["ownership"],"ownerParty":p["owner_party"],
                      "party":p["customer"],"orderRef":p["order_ref"],"remarks":p["remarks"],"reference":p["order_ref"],"reversed":bool(p["reversed_at"])}
                if (not start or item["date"]>=start) and (not end or item["date"]<=end) and (not party or party.lower() in (item["party"]+" "+item["ownerParty"]).lower()) and (not order or order.lower() in item["orderRef"].lower()) and (not tx_type or tx_type in ("Production","Production (Rejected)")):
                    out.append(item)
            return sorted(out,key=lambda r:(r["date"],r["transactionNo"]))

    def report_data(self, start: str = "", end: str = "") -> dict:
        if start: self._date(start,"Start date")
        if end: self._date(end,"End date")
        with self.lock:
            prod_sql=" WHERE production_date>=?" if start else " WHERE 1=1"; pa=[start] if start else []
            if end: prod_sql+=" AND production_date<=?"; pa.append(end)
            prods=[dict(r) for r in self.db.execute(f"SELECT p.*,f.code,f.name,f.part_no FROM production_entries p JOIN finished_products f ON f.id=p.product_id{prod_sql.replace('production_date','p.production_date')} ORDER BY p.production_date,p.id",pa)]
            dis_sql=" WHERE dispatch_date>=?" if start else " WHERE 1=1"; da=[start] if start else []
            if end: dis_sql+=" AND dispatch_date<=?"; da.append(end)
            dispatches=[dict(r) for r in self.db.execute(f"SELECT d.*,f.code,f.name,f.part_no FROM dispatch_entries d JOIN finished_products f ON f.id=d.product_id{dis_sql.replace('dispatch_date','d.dispatch_date')} ORDER BY d.dispatch_date,d.id",da)]
            grouped={}
            for p in prods:
                if not p["order_ref"]: continue
                key=(p["product_id"],p["order_ref"])
                row=grouped.setdefault(key,{"code":p["code"],"name":p["name"],"part_no":p["part_no"],"order_ref":p["order_ref"],"planned_quantity":0.0,"quantity_produced":0.0,"accepted_quantity":0.0,"rejected_quantity":0.0,"unit":p["unit"],"last_date":p["production_date"]})
                row["planned_quantity"]=max(row["planned_quantity"],float(p["planned_quantity"] or 0))
                row["quantity_produced"]+=float(p["quantity_produced"])
                row["accepted_quantity"]+=float(p["accepted_quantity"])
                row["rejected_quantity"]+=float(p["rejected_quantity"])
                row["last_date"]=max(row["last_date"],p["production_date"])
            orders=list(grouped.values())
            for r in orders: r["completion_percent"]=(r["accepted_quantity"]/r["planned_quantity"]*100 if r["planned_quantity"] else None)
            return {"summary":self.summary(start,end),"products":self.stock(),"production":prods,"dispatches":dispatches,"orders":orders,
                    "transactions":[dict(r) for r in self.db.execute("SELECT t.*,p.code,p.name,p.part_no FROM finished_stock_transactions t JOIN finished_products p ON p.id=t.product_id ORDER BY t.tx_date,t.id")]}

    def export_data(self) -> dict:
        with self.lock:
            tables=("finished_products","finished_bom","production_entries","dispatch_entries","finished_stock_transactions","raw_consumptions","raw_material_adjustments")
            data={t:[dict(r) for r in self.db.execute(f"SELECT * FROM {t}")] for t in tables}
            data["raw_material_transactions"]=[dict(r) for r in self.db.execute("SELECT * FROM raw_material_transactions WHERE id LIKE 'FP-RAW-%'")]
            data["schemaVersion"]=SCHEMA_VERSION
            return data

    def restore_data(self, payload: dict) -> None:
        if not isinstance(payload,dict) or int(payload.get("schemaVersion",0))>SCHEMA_VERSION:
            raise ValueError("Finished product backup version is not supported.")
        names=("finished_products","finished_bom","production_entries","dispatch_entries","finished_stock_transactions","raw_consumptions","raw_material_adjustments")
        for n in names:
            if not isinstance(payload.get(n,[]),list): raise ValueError("Finished product backup is invalid.")
        with self.transaction() as db:
            # Insert parent records before child records; only finished-product tables are replaced.
            for t in ("raw_material_adjustments","raw_consumptions"):
                db.execute(f"DELETE FROM {t}")
            db.execute("DELETE FROM finished_stock_transactions WHERE reverses_transaction_id IS NOT NULL")
            for t in ("finished_stock_transactions","dispatch_entries","production_entries","finished_bom","finished_products"):
                db.execute(f"DELETE FROM {t}")
            db.execute("DELETE FROM raw_material_transactions WHERE id LIKE 'FP-RAW-%'")
            cols={t:[r[1] for r in db.execute(f"PRAGMA table_info({t})")] for t in names}
            for row in payload.get("raw_material_transactions",[]):
                use={k:v for k,v in row.items() if k in {r[1] for r in db.execute("PRAGMA table_info(raw_material_transactions)")}}
                if use:
                    keys=list(use); marks=','.join('?' for _ in keys)
                    db.execute(f"INSERT INTO raw_material_transactions({','.join(keys)}) VALUES({marks})",[use[k] for k in keys])
            for t in ("finished_products","production_entries","dispatch_entries","finished_stock_transactions","finished_bom","raw_consumptions","raw_material_adjustments"):
                for row in payload.get(t,[]):
                    use={k:v for k,v in row.items() if k in cols[t]}
                    if not use: continue
                    keys=list(use); marks=','.join('?' for _ in keys)
                    db.execute(f"INSERT INTO {t}({','.join(keys)}) VALUES({marks})",[use[k] for k in keys])

    def clear_finished_products(self) -> None:
        with self.transaction() as db:
            db.execute("DELETE FROM raw_material_adjustments")
            db.execute("DELETE FROM raw_consumptions")
            db.execute("DELETE FROM finished_stock_transactions WHERE reverses_transaction_id IS NOT NULL")
            for t in ("finished_stock_transactions","dispatch_entries","production_entries","finished_bom","finished_products"):
                db.execute(f"DELETE FROM {t}")
            db.execute("DELETE FROM raw_material_transactions WHERE id LIKE 'FP-RAW-%'")


class FinishedProductAPI:
    """Thin, JSON-safe pywebview bridge. Errors are returned in a stable shape."""

    def __init__(self, store: FinishedProductStore):
        self.store=store

    @staticmethod
    def _result(fn, *args):
        try: return {"ok":True,"data":fn(*args)}
        except Exception as exc: return {"ok":False,"error":str(exc)}

    def sync_raw_materials(self, materials, transactions):
        return self._result(self.store.sync_raw_materials,materials,transactions)

    def get_products(self, search="", include_inactive=True): return self._result(self.store.products,search,bool(include_inactive))
    def get_stock(self, search="", status=""): return self._result(self.store.stock,search,status)
    def get_owner_balance(self, product_id, ownership, owner_party=""): return self._result(self.store.owner_balance,product_id,ownership,owner_party)
    def get_summary(self, start="", end=""): return self._result(self.store.summary,start,end)
    def get_history(self, product_id, start="", end="", party="", order="", tx_type=""):
        return self._result(lambda:self.store.history(product_id,start=start,end=end,party=party,order=order,tx_type=tx_type))
    def get_reports(self, start="", end=""): return self._result(self.store.report_data,start,end)

    def save_product(self, data, materials, transactions):
        def op(): self.store.sync_raw_materials(materials,transactions); return self.store.save_product(data)
        return self._result(op)

    def set_product_active(self, product_id, active): return self._result(self.store.set_product_active,product_id,active)

    def post_production(self, data, materials, transactions):
        def op(): self.store.sync_raw_materials(materials,transactions); return self.store.post_production(data)
        return self._result(op)

    def post_inward(self, data): return self._result(self.store.post_inward,data)
    def post_dispatch(self, data): return self._result(self.store.post_dispatch,data)
    def reverse_transaction(self, tx_no, reason, approved_by): return self._result(self.store.reverse_transaction,tx_no,reason,approved_by)
    def pending_raw_adjustments(self): return self._result(self.store.pending_raw_adjustments)
    def acknowledge_raw_adjustments(self, ids): return self._result(self.store.acknowledge_raw_adjustments,ids)
    def export_data(self): return self._result(self.store.export_data)

    def restore_data(self, data, materials, transactions):
        def op(): self.store.sync_raw_materials(materials,transactions); self.store.restore_data(data); return True
        return self._result(op)

    def clear_data(self): return self._result(self.store.clear_finished_products)
