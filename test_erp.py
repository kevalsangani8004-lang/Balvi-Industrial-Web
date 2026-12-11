import tempfile, unittest
from pathlib import Path
from balvi_erp import Store

class LedgerTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory(); self.s=Store(Path(self.tmp.name)/'test.sqlite3')
        self.m=self.s.add_material(dict(name='Steel bar',unit='KG',min_stock=10,ownership='Company'))
        self.mid=self.s.one('select id from materials where code=?',(self.m,))[0]
    def tearDown(self): self.s.close(); self.tmp.cleanup()
    def test_inward_outward_and_running_balance(self):
        self.s.post(self.mid,'Inward',25,ownership='Company'); self.assertEqual(self.s.balance(self.mid,'Company'),25)
        self.s.post(self.mid,'Outward',7,ownership='Company'); self.assertEqual(self.s.balance(self.mid,'Company'),18)
        self.assertEqual([b for _,b in self.s.history(self.mid)],[25,18])
    def test_negative_stock_rejected_without_partial_transaction(self):
        with self.assertRaises(ValueError): self.s.post(self.mid,'Outward',1,ownership='Company')
        self.assertEqual(self.s.rows('select count(*) from transactions')[0][0],0)
    def test_ownership_balances_are_separate(self):
        self.s.post(self.mid,'Inward',5,ownership='Customer'); self.s.post(self.mid,'Inward',8,ownership='Company')
        self.assertEqual(self.s.balance(self.mid,'Customer'),5); self.assertEqual(self.s.balance(self.mid,'Company'),8)
        with self.assertRaises(ValueError): self.s.post(self.mid,'Outward',6,ownership='Customer')
    def test_backup_restore(self):
        self.s.post(self.mid,'Inward',19,ownership='Company'); backup=Path(self.tmp.name)/'backup.sqlite3'; self.s.backup(backup)
        self.s.post(self.mid,'Inward',2,ownership='Company'); self.s.restore(backup)
        self.assertEqual(self.s.balance(self.mid,'Company'),19)
    def test_duplicate_or_invalid_qty_does_not_change_ledger(self):
        with self.assertRaises(ValueError): self.s.post(self.mid,'Inward',0)
        self.assertEqual(self.s.rows('select count(*) from transactions')[0][0],0)

    def test_legacy_database_migrates_without_changing_original(self):
        legacy=Path(self.tmp.name)/'legacy.sqlite3'; db=__import__('sqlite3').connect(legacy)
        db.executescript("""
        CREATE TABLE materials(id INTEGER PRIMARY KEY,code TEXT,name TEXT,unit TEXT,opening REAL,reorder_level REAL,ownership TEXT,party TEXT,location TEXT,dimensions TEXT,created_at TEXT);
        CREATE TABLE transactions(id INTEGER PRIMARY KEY,txn_date TEXT,movement TEXT,material_id INTEGER,qty REAL,party TEXT,reference TEXT,location TEXT,remarks TEXT);
        CREATE TABLE instruments(id INTEGER PRIMARY KEY,code TEXT,name TEXT,instrument_type TEXT,make TEXT,serial TEXT,measuring_range TEXT,resolution TEXT,location TEXT,custodian TEXT,last_cal_date TEXT,interval_months INTEGER,due_date TEXT,agency TEXT,certificate TEXT,condition TEXT,remarks TEXT);
        CREATE TABLE calibrations(id INTEGER PRIMARY KEY,instrument_id INTEGER,cal_date TEXT,result TEXT,due_date TEXT,agency TEXT,certificate TEXT,remarks TEXT);
        INSERT INTO materials VALUES(1,'OLD-1','Legacy steel','KG',10,2,'Company-owned','','Rack A','40mm','2024-01-01');
        INSERT INTO transactions VALUES(1,'2024-01-03','Inward',1,5,'Supplier A','CH-1','Rack A','legacy receipt');
        INSERT INTO transactions VALUES(2,'2024-01-04','Outward',1,3,'','ISS-1','Machine 1','legacy issue');
        INSERT INTO instruments VALUES(1,'GA-1','Caliper','Gauge','Acme','SN1','0-150 mm','0.01 mm','QA','Operator','2025-01-01',12,'2026-01-01','Lab A','CERT1','Pass','');
        INSERT INTO calibrations VALUES(1,1,'2025-01-01','Pass','2026-01-01','Lab A','CERT1','OK');
        """); db.commit(); db.close()
        migrated=Store(legacy)
        self.assertEqual(migrated.path.name,'balvi_erp_v2.sqlite3')
        self.assertEqual(migrated.rows('select count(*) from materials')[0][0],1)
        self.assertEqual(migrated.rows('select count(*) from calibrations')[0][0],1)
        self.assertEqual(migrated.balance(1,'Company'),12)
        self.assertEqual(Store._is_legacy(legacy),True)
        backups=list(Path(self.tmp.name).glob('balvi_erp_legacy_backup_*.sqlite3'))
        self.assertEqual(len(backups),1)
        migrated.close()

if __name__=='__main__': unittest.main()
