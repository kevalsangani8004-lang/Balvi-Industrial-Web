import unittest
from pathlib import Path


ROOT = Path(__file__).resolve().parent
MIGRATION = ROOT / "supabase" / "migrations" / "20261030150000_balvi_schema_auth.sql"


class MigrationContractTests(unittest.TestCase):
    def test_business_tables_are_rls_protected_and_read_only_to_desktop(self):
        sql = MIGRATION.read_text(encoding="utf-8").lower()
        tables = ["companies", "company_memberships", "materials", "material_transactions", "instruments",
                  "calibration_records", "finished_products", "production_entries", "dispatch_entries",
                  "finished_stock_transactions", "raw_consumptions", "raw_material_adjustments"]
        for table in tables:
            with self.subTest(table=table):
                self.assertIn(f"alter table public.{table} enable row level security", sql)
                self.assertIn(f"public.{table} for select to authenticated", sql)
        self.assertIn("grant select on table public.companies", sql)
        self.assertIn("from anon, authenticated", sql)
        self.assertNotIn("for insert to authenticated", sql)
        self.assertNotIn("for update to authenticated", sql)
        self.assertNotIn("for delete to authenticated", sql)

    def test_fixed_company_roles_and_stock_precision_constraints_exist(self):
        sql = MIGRATION.read_text(encoding="utf-8").lower()
        self.assertIn("balvi industrial corporation", sql)
        self.assertIn("('admin','administrator')", sql)
        self.assertIn("unique (company_id, idempotency_key)", sql)
        self.assertIn("quantity numeric(18,6) not null check (quantity > 0)", sql)
        self.assertIn("private.has_permission", sql)


if __name__ == "__main__":
    unittest.main()
