import tempfile
import unittest
import sqlite3
from pathlib import Path

from finished_products import FinishedProductStore


class FinishedProductTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.store=FinishedProductStore(Path(self.tmp.name)/"finished.sqlite3")
        self.raw=[{"id":"raw-1","code":"BIC-0001","name":"Steel bar","unit":"KG","opening":100,"owner":"Company Owned","party":""}]
        self.store.sync_raw_materials(self.raw,[])
        self.product=self.store.save_product({"name":"Shaft","category":"Machined","partNo":"SH-10","revision":"A",
            "materialGrade":"EN8","dimensions":"Ø25 x 100 mm","unit":"PCS","minStock":3,"ownership":"Company"})

    def tearDown(self):
        self.store.close()
        self.tmp.cleanup()

    def test_product_master_add_edit_and_automatic_unique_id(self):
        second=self.store.save_product({"name":"Bracket","unit":"PCS","ownership":"Company"})
        self.assertNotEqual(self.product["code"],second["code"])
        edited=self.store.save_product({"id":self.product["id"],"name":"Shaft Rev B","unit":"PCS","ownership":"Company","active":True})
        self.assertEqual(edited["code"],self.product["code"])
        self.assertEqual(next(p["name"] for p in self.store.products() if p["id"]==self.product["id"]),"Shaft Rev B")

    def test_production_accepted_stock_and_rejected_not_added(self):
        result=self.store.post_production({"idempotencyKey":"prod-1","productId":self.product["id"],"date":"2026-10-29",
            "quantityProduced":12,"rejectedQuantity":2,"unit":"PCS"})
        self.assertEqual(result["acceptedQuantity"],10)
        self.assertEqual(result["rejectedQuantity"],2)
        stock=self.store.stock()[0]
        self.assertEqual(stock["availableStock"],10)
        self.assertEqual(stock["rejectedQuantity"],2)

    def test_reject_greater_than_produced_is_atomic(self):
        with self.assertRaises(ValueError):
            self.store.post_production({"idempotencyKey":"bad-prod","productId":self.product["id"],"date":"2026-10-29",
                "quantityProduced":4,"rejectedQuantity":5})
        self.assertEqual(self.store.db.execute("SELECT COUNT(*) FROM production_entries").fetchone()[0],0)
        self.assertEqual(self.store.stock()[0]["availableStock"],0)

    def test_dispatch_reduces_stock_and_over_dispatch_is_rejected(self):
        self.store.post_production({"idempotencyKey":"prod-2","productId":self.product["id"],"date":"2026-10-29","quantityProduced":10,"rejectedQuantity":0})
        self.store.post_dispatch({"idempotencyKey":"dispatch-1","productId":self.product["id"],"date":"2026-10-29","quantity":4,"unit":"PCS","party":"Buyer"})
        self.assertEqual(self.store.stock()[0]["availableStock"],6)
        with self.assertRaisesRegex(ValueError,"exceeds available"):
            self.store.post_dispatch({"idempotencyKey":"dispatch-too-much","productId":self.product["id"],"date":"2026-10-29","quantity":7,"unit":"PCS","party":"Buyer"})
        self.assertEqual(self.store.db.execute("SELECT COUNT(*) FROM dispatch_entries").fetchone()[0],1)

    def test_duplicate_production_does_not_double_post_or_consume(self):
        bom=self.store.save_product({"id":self.product["id"],"name":"Shaft","unit":"PCS","ownership":"Company"},
                                    [{"materialId":"raw-1","quantityPerUnit":2,"unit":"KG"}])
        data={"idempotencyKey":"prod-idempotent","productId":bom["id"],"date":"2026-10-29","quantityProduced":5,
              "rejectedQuantity":1,"useBOM":True}
        first=self.store.post_production(data)
        second=self.store.post_production(data)
        self.assertFalse(first["duplicate"])
        self.assertTrue(second["duplicate"])
        self.assertEqual(self.store.stock()[0]["availableStock"],4)
        self.assertEqual(self.store._raw_balance(self.store.db,"raw-1"),90)
        self.assertEqual(self.store.db.execute("SELECT COUNT(*) FROM raw_consumptions").fetchone()[0],1)

    def test_bom_consumption_is_atomic_with_production_and_pending_sync(self):
        self.store.save_product({"id":self.product["id"],"name":"Shaft","unit":"PCS","ownership":"Company"},
                                [{"materialId":"raw-1","quantityPerUnit":2,"unit":"KG"}])
        with self.assertRaisesRegex(ValueError,"Insufficient raw material"):
            self.store.post_production({"idempotencyKey":"prod-short","productId":self.product["id"],"date":"2026-10-29",
                "quantityProduced":60,"rejectedQuantity":0,"useBOM":True})
        self.assertEqual(self.store.db.execute("SELECT COUNT(*) FROM production_entries").fetchone()[0],0)
        self.assertEqual(self.store._raw_balance(self.store.db,"raw-1"),100)
        self.assertEqual(self.store.pending_raw_adjustments(),[])

    def test_bom_consumption_accounts_for_rejected_production(self):
        self.store.save_product({"id":self.product["id"],"name":"Shaft","unit":"PCS","ownership":"Company"},
                                [{"materialId":"raw-1","quantityPerUnit":2,"unit":"KG"}])
        result=self.store.post_production({"idempotencyKey":"all-rejected","productId":self.product["id"],"date":"2026-10-29",
            "quantityProduced":3,"rejectedQuantity":3,"useBOM":True})
        self.assertEqual(result["acceptedQuantity"],0)
        self.assertEqual(self.store.stock()[0]["availableStock"],0)
        self.assertEqual(self.store._raw_balance(self.store.db,"raw-1"),94)
        self.assertEqual(self.store.history(self.product["id"])[0]["rejectedQuantity"],3)

    def test_customer_owned_stock_is_separate_and_dispatch_requires_authority(self):
        customer_product=self.store.save_product({"name":"Customer Gear","unit":"PCS","ownership":"Customer","ownerParty":"Acme"})
        self.store.post_production({"idempotencyKey":"customer-prod","productId":customer_product["id"],"date":"2026-10-29",
            "quantityProduced":6,"rejectedQuantity":0,"ownership":"Customer","ownerParty":"Acme"})
        self.assertEqual(self.store.owner_balance(customer_product["id"],"Customer","Acme"),6)
        self.assertEqual(self.store.owner_balance(customer_product["id"],"Company",""),0)
        with self.assertRaisesRegex(ValueError,"customer-owned stock"):
            self.store.post_dispatch({"idempotencyKey":"customer-dispatch-bad","productId":customer_product["id"],"date":"2026-10-29","quantity":1,"party":"Other"})
        authorized=self.store.post_dispatch({"idempotencyKey":"customer-dispatch-ok","productId":customer_product["id"],"date":"2026-10-29",
            "quantity":1,"party":"Other","authorized":True,"authorizedBy":"Manager","authorizationReason":"Written approval"})
        self.assertTrue(authorized["dispatchNo"].startswith("BIC-FPD-"))
        self.assertEqual(self.store.owner_balance(customer_product["id"],"Customer","Acme"),5)

    def test_inward_requires_authorized_adjustment_and_duplicate_key(self):
        data={"idempotencyKey":"opening-1","productId":self.product["id"],"date":"2026-10-29","source":"Stock Adjustment","quantity":8,"party":"","reference":"OPEN-1"}
        with self.assertRaisesRegex(ValueError,"authorised approver"):
            self.store.post_inward(data)
        data.update(authorized=True,authorizedBy="Manager",authorizationReason="Opening balance count")
        first=self.store.post_inward(data); second=self.store.post_inward(data)
        self.assertFalse(first["duplicate"]); self.assertTrue(second["duplicate"])
        self.assertEqual(self.store.stock()[0]["availableStock"],8)

    def test_history_running_balance_filters_and_reversal_workflow(self):
        p=self.product["id"]
        self.store.post_production({"idempotencyKey":"p1","productId":p,"date":"2026-10-27","quantityProduced":10,"rejectedQuantity":1,"orderRef":"WO-1"})
        self.store.post_dispatch({"idempotencyKey":"d1","productId":p,"date":"2026-10-28","quantity":3,"party":"Buyer","orderRef":"SO-2"})
        history=self.store.history(p)
        self.assertEqual([x["runningBalance"] for x in history],[9,6])
        self.assertEqual(len(self.store.history(p,party="Buyer")),1)
        with self.assertRaisesRegex(ValueError,"remaining product stock"):
            self.store.reverse_transaction("BIC-FPP-000001","Wrong quantity","Manager")
        self.store.reverse_transaction("BIC-FPD-000001","Dispatch mistake","Manager")
        self.store.reverse_transaction("BIC-FPP-000001","Production correction","Manager")
        self.assertEqual(self.store.stock()[0]["availableStock"],0)
        with self.assertRaisesRegex(ValueError,"already been reversed"):
            self.store.reverse_transaction("BIC-FPP-000001","Repeat","Manager")

    def test_reports_date_filters_and_low_out_stock_cards(self):
        self.store.post_production({"idempotencyKey":"report-prod","productId":self.product["id"],"date":"2026-10-02","quantityProduced":5,"rejectedQuantity":1})
        report=self.store.report_data("2026-10-01","2026-10-05")
        self.assertEqual(report["summary"]["acceptedProduction"],4)
        self.assertEqual(report["summary"]["rejectedQuantity"],1)
        self.assertEqual(len(report["production"]),1)
        self.assertEqual(report["summary"]["lowStock"],0)

    def test_order_completion_uses_planned_quantity_and_accumulates_entries(self):
        for key,qty in (("order-a",3),("order-b",6)):
            self.store.post_production({"idempotencyKey":key,"productId":self.product["id"],"date":"2026-10-10",
                "quantityProduced":qty,"rejectedQuantity":0,"plannedQuantity":10,"orderRef":"WO-10"})
        order=self.store.report_data()["orders"][0]
        self.assertEqual(order["planned_quantity"],10)
        self.assertEqual(order["accepted_quantity"],9)
        self.assertEqual(order["completion_percent"],90)

    def test_full_backup_restore_and_restart_persist_finished_records(self):
        self.store.save_product({"id":self.product["id"],"name":"Shaft","unit":"PCS","ownership":"Company"},
                                [{"materialId":"raw-1","quantityPerUnit":1,"unit":"KG"}])
        self.store.post_production({"idempotencyKey":"backup-prod","productId":self.product["id"],"date":"2026-10-29","quantityProduced":5,"rejectedQuantity":0,"useBOM":True})
        backup=self.store.export_data()
        self.assertIn("finished_products",backup)
        self.store.clear_finished_products()
        self.assertEqual(self.store.products(),[])
        self.store.restore_data(backup)
        self.assertEqual(self.store.stock()[0]["availableStock"],5)
        self.assertEqual(len(self.store.pending_raw_adjustments()),1)
        path=self.store.path
        self.store.close()
        self.store=FinishedProductStore(path)
        self.assertEqual(self.store.stock()[0]["availableStock"],5)

    def test_schema_migration_adds_order_quantity_without_losing_records(self):
        path=self.store.path
        code=self.product["code"]
        self.store.close()
        db=sqlite3.connect(path)
        db.execute("ALTER TABLE production_entries DROP COLUMN planned_quantity")
        db.execute("UPDATE schema_version SET version=1")
        db.commit();db.close()
        self.store=FinishedProductStore(path)
        product=next(p for p in self.store.products() if p["code"]==code)
        self.assertEqual(product["name"],"Shaft")
        self.assertEqual(self.store.db.execute("SELECT version FROM schema_version").fetchone()[0],2)
        self.assertIn("planned_quantity",{r[1] for r in self.store.db.execute("PRAGMA table_info(production_entries)")})

    def test_html_integrates_module_in_existing_interface_and_backup(self):
        html=(Path(__file__).parent/"outputs"/"Balvi_ERP.html").read_text(encoding="utf-8")
        for token in ("data-view=\"finished\"","id=\"finished\"","id=\"fpProductForm\"","id=\"fpProductionForm\"","id=\"fpDispatchForm\"","Finished Goods Overview"):
            self.assertIn(token,html)
        self.assertIn("finishedProducts",(Path(__file__).parent/"finished_products_ui.js").read_text(encoding="utf-8"))


if __name__=="__main__":
    unittest.main()
