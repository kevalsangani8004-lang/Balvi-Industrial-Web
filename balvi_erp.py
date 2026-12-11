"""BALVI INDUSTRIAL CORPORATION desktop ERP. Python stdlib UI and SQLite ledger."""
from __future__ import annotations
import csv, json, os, shutil, sqlite3, sys, tempfile, zipfile
from datetime import date, datetime, timedelta
from pathlib import Path
import tkinter as tk
from tkinter import ttk, messagebox, filedialog

APP_VERSION = "1.0.0"
COMPANY = "BALVI INDUSTRIAL CORPORATION"
DATA_DIR = Path(os.environ.get("LOCALAPPDATA", Path.home())) / "BalviIndustrialERP"
DB_PATH = DATA_DIR / "balvi_erp.sqlite3"

SCHEMA = """
PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS materials(id INTEGER PRIMARY KEY, code TEXT UNIQUE NOT NULL, name TEXT NOT NULL, category TEXT, material_type TEXT, grade TEXT, shape TEXT, diameter TEXT, thickness TEXT, width TEXT, length TEXT, other_dimensions TEXT, unit TEXT NOT NULL, min_stock REAL NOT NULL DEFAULT 0, ownership TEXT NOT NULL DEFAULT 'Company', party TEXT, location TEXT, notes TEXT, active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS transactions(id INTEGER PRIMARY KEY, code TEXT UNIQUE NOT NULL, date TEXT NOT NULL, material_id INTEGER NOT NULL REFERENCES materials(id), kind TEXT NOT NULL CHECK(kind IN ('Inward','Outward','Reversal')), quantity REAL NOT NULL CHECK(quantity>0), unit TEXT NOT NULL, party TEXT, reference TEXT, destination TEXT, reason TEXT, ownership TEXT NOT NULL, remarks TEXT, attachment TEXT, reverses_id INTEGER REFERENCES transactions(id), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX IF NOT EXISTS ix_tx_material_date ON transactions(material_id,date,id);
CREATE TABLE IF NOT EXISTS instruments(id INTEGER PRIMARY KEY, code TEXT UNIQUE NOT NULL, name TEXT NOT NULL, instrument_type TEXT, manufacturer TEXT, model TEXT, serial TEXT, measurement_range TEXT, resolution TEXT, unit TEXT, location TEXT, responsible TEXT, interval_months INTEGER NOT NULL DEFAULT 12, last_date TEXT, next_due TEXT, provider TEXT, certificate TEXT, result TEXT, notes TEXT, attachment TEXT, active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS calibrations(id INTEGER PRIMARY KEY, instrument_id INTEGER NOT NULL REFERENCES instruments(id), cal_date TEXT NOT NULL, certificate TEXT, provider TEXT, result TEXT, next_due TEXT, remarks TEXT);
CREATE TABLE IF NOT EXISTS parties(id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE, kind TEXT NOT NULL, phone TEXT, email TEXT, address TEXT, active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY, at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, action TEXT NOT NULL, details TEXT);
CREATE TABLE IF NOT EXISTS schema_version(version INTEGER NOT NULL);
"""

class Store:
    def __init__(self, path=DB_PATH):
        self.path=Path(path)
        if self.path.exists() and self._is_legacy(self.path):
            legacy=self.path
            version=2
            target=legacy.with_name(f'balvi_erp_v{version}.sqlite3')
            while target.exists() and self._is_legacy(target):
                version+=1; target=legacy.with_name(f'balvi_erp_v{version}.sqlite3')
            if not target.exists(): self._migrate_legacy(legacy,target)
            self.path=target
        self.path.parent.mkdir(parents=True,exist_ok=True)
        self.db=sqlite3.connect(self.path); self.db.row_factory=sqlite3.Row; self.db.execute('PRAGMA foreign_keys=ON'); self.db.executescript(SCHEMA)
        if not self.db.execute('select 1 from schema_version').fetchone(): self.db.execute('insert into schema_version values(1)')
        self.db.commit()
    @staticmethod
    def _is_legacy(path):
        db=sqlite3.connect(path)
        try:
            tables={r[0] for r in db.execute("select name from sqlite_master where type='table'")}
            if not {'materials','transactions','instruments'}.issubset(tables): return False
            required={'materials':{'id','code','name','unit','ownership'},'transactions':{'id','code','date','kind','quantity','material_id','unit','ownership'},'instruments':{'id','code','name','next_due','active'}}
            return any(not cols.issubset({r[1] for r in db.execute(f'pragma table_info({table})')}) for table,cols in required.items())
        finally: db.close()
    @staticmethod
    def _migrate_legacy(source_path,target_path):
        source=sqlite3.connect(source_path); source.row_factory=sqlite3.Row
        target=sqlite3.connect(target_path); target.row_factory=sqlite3.Row; target.execute('PRAGMA foreign_keys=ON'); target.executescript(SCHEMA)
        backup=source_path.with_name('balvi_erp_legacy_backup_'+datetime.now().strftime('%Y%m%d-%H%M%S')+'.sqlite3')
        safe=sqlite3.connect(backup)
        try: source.backup(safe)
        finally: safe.close()
        def val(row,*names,default=''):
            for name in names:
                if name in row.keys() and row[name] is not None: return row[name]
            return default
        def owner(value): return 'Customer' if 'customer' in str(value).lower() else 'Company'
        try:
            with target:
                material_rows=source.execute('select * from materials order by id').fetchall(); materials={}
                for r in material_rows:
                    mid=int(val(r,'id',default=0)); own=owner(val(r,'ownership',default='Company'))
                    code=str(val(r,'code',default=f'MAT-LEG-{mid:06d}')) or f'MAT-LEG-{mid:06d}'
                    unit=str(val(r,'unit',default='PCS') or 'PCS')
                    target.execute('insert into materials(id,code,name,category,material_type,grade,shape,diameter,thickness,width,length,other_dimensions,unit,min_stock,ownership,party,location,notes,active) values(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,1)',(mid,code,str(val(r,'name',default='Legacy material')),str(val(r,'category')),str(val(r,'material_type')),str(val(r,'grade')),str(val(r,'shape')),str(val(r,'diameter')),str(val(r,'thickness')),str(val(r,'width')),str(val(r,'length')),str(val(r,'dimensions','other_dimensions')),unit,float(val(r,'reorder_level','min_stock','minimum_stock',default=0) or 0),own,str(val(r,'party')),str(val(r,'location')),str(val(r,'notes','remarks'))))
                    materials[mid]=(code,unit,own)
                    opening=float(val(r,'opening','opening_qty','opening_stock',default=0) or 0)
                    if opening>0: target.execute('insert into transactions(code,date,material_id,kind,quantity,unit,ownership,remarks) values(?,?,?,?,?,?,?,?)',(f'OPENING-LEG-{mid:06d}',str(val(r,'created_at',default=date.today().isoformat()))[:10],mid,'Inward',opening,unit,own,'Migrated opening balance'))
                for r in source.execute('select * from transactions order by id').fetchall():
                    mid=int(val(r,'material_id',default=0))
                    if mid not in materials: continue
                    movement=str(val(r,'kind','movement',default='Inward')).strip().lower(); kind='Inward' if movement.startswith(('in','rec')) else 'Outward'
                    qty=float(val(r,'quantity','qty',default=0) or 0)
                    if qty<=0: continue
                    code=str(val(r,'code','txn_no','transaction_no',default=f'LEGACY-{int(val(r,"id",default=0)):08d}'))
                    mcode,unit,own=materials[mid]
                    target.execute('insert into transactions(code,date,material_id,kind,quantity,unit,party,reference,destination,reason,ownership,remarks) values(?,?,?,?,?,?,?,?,?,?,?,?)',(code,str(val(r,'date','txn_date',default=date.today().isoformat()))[:10],mid,kind,qty,unit,str(val(r,'party','supplier','customer')),str(val(r,'reference','challan','po_no')),str(val(r,'location','destination')),str(val(r,'reason')),own,str(val(r,'remarks','notes'))))
                for r in source.execute('select * from instruments order by id').fetchall():
                    iid=int(val(r,'id',default=0)); code=str(val(r,'code',default=f'INS-LEG-{iid:06d}'))
                    target.execute('insert into instruments(id,code,name,instrument_type,manufacturer,model,serial,measurement_range,resolution,unit,location,responsible,interval_months,last_date,next_due,provider,certificate,result,notes,attachment,active) values(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,1)',(iid,code,str(val(r,'name',default='Legacy instrument')),str(val(r,'instrument_type')),str(val(r,'manufacturer','make')),str(val(r,'model')),str(val(r,'serial','serial_number')),str(val(r,'measurement_range','measuring_range')),str(val(r,'resolution')),str(val(r,'unit')),str(val(r,'location')),str(val(r,'responsible','custodian')),int(val(r,'interval_months',default=12) or 12),str(val(r,'last_date','last_cal_date'))[:10] if val(r,'last_date','last_cal_date') else '',str(val(r,'next_due','due_date'))[:10] if val(r,'next_due','due_date') else '',str(val(r,'provider','agency')),str(val(r,'certificate')),str(val(r,'result','condition')),str(val(r,'notes','remarks')),str(val(r,'attachment'))))
                if 'calibrations' in {r[0] for r in source.execute("select name from sqlite_master where type='table'")}:
                    for r in source.execute('select * from calibrations order by id').fetchall():
                        iid=int(val(r,'instrument_id',default=0))
                        if target.execute('select 1 from instruments where id=?',(iid,)).fetchone(): target.execute('insert into calibrations(instrument_id,cal_date,certificate,provider,result,next_due,remarks) values(?,?,?,?,?,?,?)',(iid,str(val(r,'cal_date','calibration_date',default=date.today().isoformat()))[:10],str(val(r,'certificate')),str(val(r,'provider','agency')),str(val(r,'result')),str(val(r,'next_due','due_date')),str(val(r,'remarks','notes'))))
                target.execute('delete from schema_version'); target.execute('insert into schema_version values(2)'); target.execute('insert into audit(action,details) values(?,?)',('legacy database migration',f'Migrated from {source_path.name}; original retained.'))
        except Exception:
            target.close(); source.close()
            if target_path.exists(): target_path.unlink()
            if backup.exists(): backup.unlink()
            raise
        target.close(); source.close()
    def close(self): self.db.close()
    def log(self, action, details=''): self.db.execute('insert into audit(action,details) values(?,?)',(action,str(details)))
    def rows(self, sql, args=()): return self.db.execute(sql,args).fetchall()
    def one(self, sql,args=()): return self.db.execute(sql,args).fetchone()
    def add_material(self, data):
        code='MAT-'+datetime.now().strftime('%y%m%d%H%M%S%f')
        cols=['name','category','material_type','grade','shape','diameter','thickness','width','length','other_dimensions','unit','min_stock','ownership','party','location','notes']
        vals=[data.get(c,'') for c in cols]; vals[11]=float(vals[11] or 0)
        with self.db:
            self.db.execute('insert into materials(code,'+','.join(cols)+') values('+','.join('?' for _ in range(len(cols)+1))+')',[code]+vals); self.log('material added',code)
        return code
    def balance(self, material_id, ownership=None):
        q="SELECT COALESCE(SUM(CASE WHEN kind='Inward' THEN quantity ELSE -quantity END),0) FROM transactions WHERE material_id=?"
        args=[material_id]
        if ownership: q+=' AND ownership=?'; args.append(ownership)
        return float(self.one(q,args)[0])
    def post(self, material_id, kind, quantity, **kw):
        quantity=float(quantity)
        if quantity<=0: raise ValueError('Quantity must be greater than zero.')
        m=self.one('select * from materials where id=? and active=1',(material_id,))
        if not m: raise ValueError('Select an active material.')
        own=kw.get('ownership') or m['ownership']
        if kind=='Outward' and self.balance(material_id,own)<quantity: raise ValueError(f'Insufficient {own.lower()} stock. Available: {self.balance(material_id,own):g} {m["unit"]}.')
        code=('IN' if kind=='Inward' else 'OUT')+'-'+datetime.now().strftime('%y%m%d%H%M%S%f')
        with self.db:
            self.db.execute('insert into transactions(code,date,material_id,kind,quantity,unit,party,reference,destination,reason,ownership,remarks,attachment) values(?,?,?,?,?,?,?,?,?,?,?,?,?)',(code,kw.get('date',date.today().isoformat()),material_id,kind,quantity,m['unit'],kw.get('party',''),kw.get('reference',''),kw.get('destination',''),kw.get('reason',''),own,kw.get('remarks',''),kw.get('attachment',''))); self.log(kind,code)
        return code
    def history(self, material_id):
        bal=0; out=[]
        for r in self.rows('select * from transactions where material_id=? order by date,id',(material_id,)):
            bal += r['quantity'] if r['kind']=='Inward' else -r['quantity']; out.append((r,bal))
        return out
    def backup(self,path):
        dest=Path(path); dest.parent.mkdir(parents=True,exist_ok=True)
        target=sqlite3.connect(dest)
        try: self.db.backup(target)
        finally: target.close()
    @staticmethod
    def validate_backup(path):
        db=sqlite3.connect(f'file:{Path(path).resolve()}?mode=ro',uri=True)
        try:
            if not db.execute("select 1 from sqlite_master where type='table' and name='materials'").fetchone(): raise ValueError('This file is not a BALVI ERP backup.')
            if db.execute('pragma integrity_check').fetchone()[0]!='ok': raise ValueError('Backup integrity check failed.')
        finally: db.close()
    def restore(self,path):
        self.validate_backup(path); safety=self.path.with_name('safety-before-restore-'+datetime.now().strftime('%Y%m%d-%H%M%S')+'.sqlite3'); self.backup(safety)
        self.db.close(); shutil.copy2(path,self.path); self.db=sqlite3.connect(self.path); self.db.row_factory=sqlite3.Row; self.db.execute('pragma foreign_keys=on')

class ERP(tk.Tk):
    def __init__(self):
        super().__init__(); self.title(COMPANY+' — Industrial ERP'); self.geometry('1360x850'); self.minsize(1050,680)
        self.store=Store(); self.migrated_legacy=self.store.path.resolve()!=DB_PATH.resolve(); self.configure(bg='#eef2f6'); self.style=ttk.Style(self); self.style.theme_use('clam'); self.style.configure('Treeview',rowheight=28,font=('Segoe UI',9)); self.style.configure('Treeview.Heading',font=('Segoe UI',9,'bold')); self.style.configure('TButton',padding=7)
        self.build(); self.protocol('WM_DELETE_WINDOW',self.close); self.show('Dashboard')
        if self.migrated_legacy: self.after(300,lambda:messagebox.showinfo('Existing data imported','Your earlier BALVI database was preserved and copied into the current ERP database. You can find the imported database and safety backup in:\n'+str(self.store.path.parent)))
    def build(self):
        side=tk.Frame(self,bg='#152d43',width=230); side.pack(side='left',fill='y'); side.pack_propagate(False)
        tk.Label(side,text='BALVI',bg='#152d43',fg='white',font=('Segoe UI',22,'bold')).pack(anchor='w',padx=22,pady=(24,0)); tk.Label(side,text='INDUSTRIAL CORPORATION',bg='#152d43',fg='#9fb4c6',font=('Segoe UI',8,'bold')).pack(anchor='w',padx=22,pady=(0,24))
        for label in ['Dashboard','Materials','Stock Inward','Stock Outward','Current Stock','Material History','Calibration','Parties & Masters','Reports','Backup & Restore']:
            tk.Button(side,text=label,anchor='w',relief='flat',bg='#152d43',fg='white',activebackground='#274863',activeforeground='white',font=('Segoe UI',10),command=lambda x=label:self.show(x)).pack(fill='x',ipady=7,padx=8)
        body=tk.Frame(self,bg='#eef2f6'); body.pack(side='left',fill='both',expand=True); self.body=body
        header=tk.Frame(body,bg='white',height=58); header.pack(fill='x'); self.title_label=tk.Label(header,text='',bg='white',fg='#19344c',font=('Segoe UI',16,'bold')); self.title_label.pack(side='left',padx=24,pady=15)
        self.content=tk.Frame(body,bg='#eef2f6'); self.content.pack(fill='both',expand=True,padx=22,pady=18)
    def show(self,page):
        self.page=page; self.title_label.config(text=page); [w.destroy() for w in self.content.winfo_children()]
        getattr(self,'page_'+page.lower().replace(' ','_').replace('&','and'))()
    def card(self,parent,title,value):
        f=tk.Frame(parent,bg='white',highlightbackground='#dbe3ea',highlightthickness=1); f.pack(side='left',fill='x',expand=True,padx=6,pady=6); tk.Label(f,text=title,bg='white',fg='#637789',font=('Segoe UI',9)).pack(anchor='w',padx=16,pady=(14,3)); tk.Label(f,text=str(value),bg='white',fg='#15334b',font=('Segoe UI',22,'bold')).pack(anchor='w',padx=16,pady=(0,14))
    def table(self,parent,cols,rows):
        f=tk.Frame(parent,bg='white'); f.pack(fill='both',expand=True,pady=8); t=ttk.Treeview(f,columns=cols,show='headings'); sy=ttk.Scrollbar(f,orient='vertical',command=t.yview); t.configure(yscrollcommand=sy.set)
        for c in cols: t.heading(c,text=c); t.column(c,width=max(90, min(220,1200//len(cols))),anchor='w')
        for r in rows: t.insert('', 'end', values=r)
        t.pack(side='left',fill='both',expand=True); sy.pack(side='right',fill='y'); return t
    def page_dashboard(self):
        s=self.store; active=s.one('select count(*) from materials where active=1')[0]; inst=s.one('select count(*) from instruments where active=1')[0]; ins=s.one("select count(*) from transactions where kind='Inward'")[0]; outs=s.one("select count(*) from transactions where kind='Outward'")[0]
        row=tk.Frame(self.content,bg='#eef2f6'); row.pack(fill='x')
        for a,b in [('Active Materials',active),('Instruments',inst),('Inward Entries',ins),('Outward Entries',outs)]: self.card(row,a,b)
        mats=s.rows('select * from materials where active=1 order by name'); lows=[]; zeros=[]
        for m in mats:
            bal=s.balance(m['id'],m['ownership'])
            if bal<=0: zeros.append(m['name'])
            elif bal<=m['min_stock']: lows.append(m['name'])
        row2=tk.Frame(self.content,bg='#eef2f6'); row2.pack(fill='x')
        for a,b in [('Low Stock',len(lows)),('Out of Stock',len(zeros)),('Due Soon',s.one("select count(*) from instruments where active=1 and next_due between date('now') and date('now','+30 day')")[0]),('Overdue Calibration',s.one("select count(*) from instruments where active=1 and next_due<date('now')")[0])]: self.card(row2,a,b)
        tk.Label(self.content,text='Recent Stock Transactions',bg='#eef2f6',fg='#19344c',font=('Segoe UI',12,'bold')).pack(anchor='w',pady=(20,4))
        self.table(self.content,['Date','Transaction','Type','Material','Qty','Unit','Ownership','Party'],[tuple(r) for r in s.rows('select t.date,t.code,t.kind,m.name,t.quantity,t.unit,t.ownership,coalesce(t.party,\'\') from transactions t join materials m on m.id=t.material_id order by t.id desc limit 12')])
    def page_materials(self):
        bar=self.toolbar(self.content); ttk.Button(bar,text='Add Material',command=self.add_material).pack(side='left'); ttk.Button(bar,text='Archive Selected',command=self.archive_material).pack(side='left',padx=6); self.search=tk.StringVar(); e=ttk.Entry(bar,textvariable=self.search,width=32); e.pack(side='right'); e.bind('<KeyRelease>',lambda _:self.refresh_materials()); tk.Label(bar,text='Search',bg='#eef2f6').pack(side='right',padx=5); self.refresh_materials()
    def refresh_materials(self):
        for w in self.content.winfo_children()[1:]: w.destroy()
        q='%'+self.search.get()+'%'; rows=self.store.rows('select id,code,name,material_type,grade,shape,ownership,party,unit,min_stock,active from materials where name like ? or code like ? order by name',(q,q)); self.mat_table=self.table(self.content,['ID','Material ID','Name','Type','Grade','Shape','Ownership','Party','Unit','Min Stock','Active'],[tuple(r) for r in rows])
    def toolbar(self,p): f=tk.Frame(p,bg='#eef2f6'); f.pack(fill='x',pady=(0,8)); return f
    def dialog(self,title,fields,submit):
        w=tk.Toplevel(self); w.title(title); w.transient(self); w.grab_set(); w.resizable(False,False); vals={}; frame=ttk.Frame(w,padding=18); frame.pack(fill='both',expand=True)
        for i,(key,label,default) in enumerate(fields):
            ttk.Label(frame,text=label).grid(row=i,column=0,sticky='w',padx=(0,18),pady=5)
            if isinstance(default,list): v=tk.StringVar(value=default[0] if default else ''); widget=ttk.Combobox(frame,textvariable=v,values=default,width=38,state='readonly')
            else: v=tk.StringVar(value=default); widget=ttk.Entry(frame,textvariable=v,width=41)
            widget.grid(row=i,column=1,sticky='ew',pady=5); vals[key]=v
        def save():
            try: submit({k:v.get().strip() for k,v in vals.items()}); w.destroy()
            except Exception as e: messagebox.showerror('Could not save',str(e),parent=w)
        ttk.Button(frame,text='Save',command=save).grid(row=len(fields),column=1,sticky='e',pady=(12,0)); w.bind('<Return>',lambda _:save()); w.wait_visibility(); w.focus_force()
    def add_material(self):
        fields=[('name','Material name',''),('category','Category','General'),('material_type','Material type','Raw Material'),('grade','Grade / specification',''),('shape','Shape / form',''),('diameter','Diameter',''),('thickness','Thickness',''),('width','Width',''),('length','Length',''),('other_dimensions','Other dimensions',''),('unit','Unit',['PCS','KG','M','L','Set','Other']),('min_stock','Minimum stock','0'),('ownership','Ownership',['Company','Customer']),('party','Customer / party',''),('location','Location / rack',''),('notes','Notes','')]
        def save(d): self.store.add_material(d); self.refresh_materials()
        self.dialog('Add Material',fields,save)
    def archive_material(self):
        i=self.selected_id(getattr(self,'mat_table',None));
        if i and messagebox.askyesno('Archive material','Archive this material? Its history will be preserved.'): self.store.db.execute('update materials set active=0 where id=?',(i,)); self.store.db.commit(); self.refresh_materials()
    def selected_id(self,t):
        if not t or not t.selection(): messagebox.showinfo('Select a row','Select a row first.'); return None
        return t.item(t.selection()[0],'values')[0]
    def material_options(self): return [f"{m['id']} — {m['code']} — {m['name']} ({m['unit']})" for m in self.store.rows('select * from materials where active=1 order by name')]
    def transaction_page(self,kind):
        bar=self.toolbar(self.content); ttk.Button(bar,text='New '+kind,command=lambda:self.stock_dialog(kind)).pack(side='left'); ttk.Button(bar,text='Refresh',command=lambda:self.show(self.page)).pack(side='left',padx=5)
        rows=self.store.rows('select t.date,t.code,m.code,m.name,t.kind,t.quantity,t.unit,t.ownership,t.party,t.reference,t.remarks from transactions t join materials m on m.id=t.material_id where t.kind=? order by t.id desc',(kind,)); self.table(self.content,['Date','Txn No.','Material ID','Material','Type','Quantity','Unit','Ownership','Party','Reference','Remarks'],[tuple(r) for r in rows])
    def page_stock_inward(self): self.transaction_page('Inward')
    def page_stock_outward(self): self.transaction_page('Outward')
    def stock_dialog(self,kind):
        opts=self.material_options()
        if not opts: messagebox.showinfo('No materials','Add a material first.'); return
        fields=[('material','Material',opts),('date','Date (YYYY-MM-DD)',date.today().isoformat()),('quantity','Quantity',''),('ownership','Ownership',['Company','Customer']),('party','Supplier / customer',''),('reference','Challan / PO / job reference',''),('destination','Department / destination',''),('reason','Issue reason',''),('remarks','Remarks',''),('attachment','Attachment path (optional)','')]
        def save(d): code=int(d['material'].split(' — ',1)[0]); self.store.post(code,kind,d['quantity'],date=d['date'],ownership=d['ownership'],party=d['party'],reference=d['reference'],destination=d['destination'],reason=d['reason'],remarks=d['remarks'],attachment=d['attachment']); self.show(self.page)
        self.dialog(kind+' Entry',fields,save)
    def page_current_stock(self):
        bar=self.toolbar(self.content); self.stock_filter=tk.StringVar(); ttk.Entry(bar,textvariable=self.stock_filter,width=28).pack(side='right'); self.stock_filter.trace_add('write',lambda *_:self.refresh_stock()); tk.Label(bar,text='Search',bg='#eef2f6').pack(side='right',padx=5); ttk.Button(bar,text='Export CSV',command=self.export_stock).pack(side='left'); self.refresh_stock()
    def stock_data(self):
        rows=[]
        for m in self.store.rows('select * from materials where active=1 order by name'):
            totalin=self.store.one("select coalesce(sum(quantity),0) from transactions where material_id=? and ownership=? and kind='Inward'",(m['id'],m['ownership']))[0]; totalout=self.store.one("select coalesce(sum(quantity),0) from transactions where material_id=? and ownership=? and kind='Outward'",(m['id'],m['ownership']))[0]; bal=totalin-totalout; status='Out of Stock' if bal<=0 else ('Low Stock' if bal<=m['min_stock'] else 'In Stock'); rows.append((m['code'],m['name'],m['material_type'],m['grade'],m['shape'],m['ownership'],m['party'],totalin,totalout,bal,m['unit'],m['min_stock'],status))
        return rows
    def refresh_stock(self):
        for w in self.content.winfo_children()[1:]: w.destroy()
        q=self.stock_filter.get().lower(); data=[r for r in self.stock_data() if not q or q in ' '.join(map(str,r)).lower()]; self.stock_table=self.table(self.content,['Material ID','Name','Type','Grade','Shape','Ownership','Party','Inward','Outward','Balance','Unit','Min Stock','Status'],data)
    def export_stock(self): self.export_rows('Current Stock',self.stock_table)
    def page_material_history(self):
        bar=self.toolbar(self.content); options=self.material_options(); self.hist_mat=tk.StringVar(value=options[0] if options else ''); box=ttk.Combobox(bar,textvariable=self.hist_mat,values=options,width=55,state='readonly'); box.pack(side='left'); box.bind('<<ComboboxSelected>>',lambda _:self.refresh_history()); ttk.Button(bar,text='Export CSV',command=lambda:self.export_rows('Material History',self.hist_table)).pack(side='left',padx=6); self.refresh_history()
    def refresh_history(self):
        for w in self.content.winfo_children()[1:]: w.destroy()
        if not self.hist_mat.get(): return
        mid=int(self.hist_mat.get().split(' — ')[0]); rows=[]
        for r,b in self.store.history(mid): rows.append((r['date'],r['code'],r['kind'],r['quantity'] if r['kind']=='Inward' else '',r['quantity'] if r['kind']=='Outward' else '',b,r['party'],r['reference'],r['remarks']))
        self.hist_table=self.table(self.content,['Date','Transaction','Type','Inward','Outward','Balance','Party','Reference','Remarks'],rows)
    def page_calibration(self):
        bar=self.toolbar(self.content); ttk.Button(bar,text='Add Instrument',command=self.add_instrument).pack(side='left'); ttk.Button(bar,text='Record Calibration',command=self.add_calibration).pack(side='left',padx=5); ttk.Button(bar,text='Refresh',command=lambda:self.show('Calibration')).pack(side='left');
        rows=self.store.rows('select id,code,name,instrument_type,manufacturer,model,serial,location,responsible,interval_months,last_date,next_due,provider,certificate,result from instruments where active=1 order by next_due'); self.instrument_table=self.table(self.content,['ID','Instrument ID','Name','Type','Manufacturer','Model','Serial','Location','Responsible','Interval (mo)','Last Cal.','Next Due','Provider','Certificate','Result'],[tuple(r) for r in rows])
        tk.Label(self.content,text='Status is calculated from the next due date (overdue / due soon within 30 days / up to date).',bg='#eef2f6',fg='#637789').pack(anchor='w')
    def add_instrument(self):
        fields=[('name','Instrument name',''),('instrument_type','Type',''),('manufacturer','Manufacturer',''),('model','Model',''),('serial','Serial number',''),('measurement_range','Range',''),('resolution','Resolution / least count',''),('unit','Unit',''),('location','Location / department',''),('responsible','Responsible person',''),('interval_months','Interval (months)','12'),('last_date','Last calibration date (YYYY-MM-DD)',''),('provider','Calibration lab',''),('certificate','Certificate number',''),('result','Result',''),('notes','Notes',''),('attachment','Certificate path','')]
        def save(d):
            interval=int(d['interval_months']); nxt=(date.fromisoformat(d['last_date'])+timedelta(days=30*interval)).isoformat() if d['last_date'] else ''
            with self.store.db: self.store.db.execute('insert into instruments(code,name,instrument_type,manufacturer,model,serial,measurement_range,resolution,unit,location,responsible,interval_months,last_date,next_due,provider,certificate,result,notes,attachment) values(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',('INS-'+datetime.now().strftime('%y%m%d%H%M%S%f'),d['name'],d['instrument_type'],d['manufacturer'],d['model'],d['serial'],d['measurement_range'],d['resolution'],d['unit'],d['location'],d['responsible'],interval,d['last_date'],nxt,d['provider'],d['certificate'],d['result'],d['notes'],d['attachment']))
            self.show('Calibration')
        self.dialog('Add Instrument',fields,save)
    def add_calibration(self):
        opts=[f"{r['id']} — {r['code']} — {r['name']}" for r in self.store.rows('select * from instruments where active=1')]
        if not opts: messagebox.showinfo('No instruments','Add an instrument first.'); return
        fields=[('instrument','Instrument',opts),('cal_date','Calibration date (YYYY-MM-DD)',date.today().isoformat()),('provider','Provider',''),('certificate','Certificate number',''),('result','Result',['Pass','Fail','Conditional']),('next_due','Next due date (YYYY-MM-DD)',''),('remarks','Remarks','')]
        def save(d):
            iid=int(d['instrument'].split(' — ')[0]); inst=self.store.one('select interval_months from instruments where id=?',(iid,)); nxt=d['next_due'] or (date.fromisoformat(d['cal_date'])+timedelta(days=30*inst[0])).isoformat()
            with self.store.db: self.store.db.execute('insert into calibrations(instrument_id,cal_date,certificate,provider,result,next_due,remarks) values(?,?,?,?,?,?,?)',(iid,d['cal_date'],d['certificate'],d['provider'],d['result'],nxt,d['remarks'])); self.store.db.execute('update instruments set last_date=?,next_due=?,certificate=?,provider=?,result=? where id=?',(d['cal_date'],nxt,d['certificate'],d['provider'],d['result'],iid))
            self.show('Calibration')
        self.dialog('Record Calibration',fields,save)
    def page_parties_and_masters(self):
        bar=self.toolbar(self.content); ttk.Button(bar,text='Add Party / Lab',command=self.add_party).pack(side='left'); rows=self.store.rows('select id,name,kind,phone,email,address,active from parties order by name'); self.table(self.content,['ID','Name','Type','Phone','Email','Address','Active'],[tuple(r) for r in rows]); ttk.Label(self.content,text='Units, categories, departments and locations are entered directly in material/instrument forms.').pack(anchor='w')
    def add_party(self):
        self.dialog('Add Party',[('name','Name',''),('kind','Type',['Supplier','Customer','Job-work party','Calibration laboratory']),('phone','Phone',''),('email','Email',''),('address','Address','')],lambda d:self._save_party(d))
    def _save_party(self,d):
        with self.store.db: self.store.db.execute('insert into parties(name,kind,phone,email,address) values(?,?,?,?,?)',(d['name'],d['kind'],d['phone'],d['email'],d['address']))
        self.show('Parties & Masters')
    def page_reports(self):
        bar=self.toolbar(self.content); ttk.Button(bar,text='Export Current Stock CSV',command=lambda:self.export_data('Current Stock',self.stock_data())).pack(side='left'); ttk.Button(bar,text='Export Transactions CSV',command=self.export_transactions).pack(side='left',padx=6); ttk.Button(bar,text='Export Calibration CSV',command=self.export_calibrations).pack(side='left'); ttk.Button(bar,text='Save Stock PDF',command=self.export_pdf).pack(side='left',padx=6); tk.Label(self.content,text='CSV files open in Excel. PDF export uses ReportLab when installed.',bg='#eef2f6',fg='#637789').pack(anchor='w',pady=10)
    def export_data(self,title,data):
        path=filedialog.asksaveasfilename(defaultextension='.csv',initialfile=title.lower().replace(' ','_')+'.csv',filetypes=[('CSV','*.csv')]);
        if not path:return
        with open(path,'w',newline='',encoding='utf-8-sig') as f:
            w=csv.writer(f); w.writerow([COMPANY,title,'Generated '+datetime.now().isoformat(timespec='minutes')]); w.writerow([x[0] for x in data and []] if False else []); w.writerows(data)
        messagebox.showinfo('Export complete',path)
    def export_rows(self,title,tree):
        if tree: self.export_data(title,[tree.item(i,'values') for i in tree.get_children()])
    def export_stock(self): self.export_rows('Current Stock',self.stock_table)
    def export_transactions(self): self.export_data('Transactions',[tuple(r) for r in self.store.rows('select date,code,kind,material_id,quantity,unit,ownership,party,reference,remarks from transactions order by date,id')])
    def export_calibrations(self): self.export_data('Calibration',[tuple(r) for r in self.store.rows('select c.cal_date,i.code,c.certificate,c.provider,c.result,c.next_due,c.remarks from calibrations c join instruments i on i.id=c.instrument_id order by c.cal_date')])
    def export_pdf(self):
        try: from reportlab.lib import colors; from reportlab.lib.pagesizes import landscape, letter; from reportlab.platypus import SimpleDocTemplate,Table,TableStyle,Paragraph,Spacer; from reportlab.lib.styles import getSampleStyleSheet
        except ImportError: messagebox.showinfo('PDF export unavailable','Install ReportLab with the provided requirements file to enable PDF export.'); return
        path=filedialog.asksaveasfilename(defaultextension='.pdf',filetypes=[('PDF','*.pdf')]);
        if not path:return
        data=self.stock_data(); doc=SimpleDocTemplate(path,pagesize=landscape(letter)); t=Table([['Material','Name','Type','Grade','Owner','Party','In','Out','Balance','Unit','Status']]+[[r[i] for i in (0,1,2,3,5,6,7,8,9,10,12)] for r in data],repeatRows=1); t.setStyle(TableStyle([('BACKGROUND',(0,0),(-1,0),colors.HexColor('#19344c')),('TEXTCOLOR',(0,0),(-1,0),colors.white),('FONTSIZE',(0,0),(-1,-1),7),('GRID',(0,0),(-1,-1),.3,colors.grey)])); doc.build([Paragraph(COMPANY,getSampleStyleSheet()['Title']),Paragraph('Current Stock — '+date.today().isoformat(),getSampleStyleSheet()['Normal']),Spacer(1,12),t]); messagebox.showinfo('PDF exported',path)
    def page_backup_and_restore(self):
        f=ttk.Frame(self.content,padding=22); f.pack(anchor='nw'); ttk.Label(f,text='Database location: '+str(self.store.path)).pack(anchor='w',pady=8); ttk.Button(f,text='Create Backup',command=self.create_backup).pack(anchor='w',pady=5); ttk.Button(f,text='Restore Backup',command=self.restore_backup).pack(anchor='w',pady=5); ttk.Label(f,text='Restore validates the selected database and saves a safety backup first.').pack(anchor='w',pady=10)
    def create_backup(self):
        p=filedialog.asksaveasfilename(defaultextension='.sqlite3',initialfile='balvi-backup-'+date.today().isoformat()+'.sqlite3',filetypes=[('SQLite database','*.sqlite3')]);
        if p:
            try:self.store.backup(p); messagebox.showinfo('Backup complete',p)
            except Exception as e:messagebox.showerror('Backup failed',str(e))
    def restore_backup(self):
        p=filedialog.askopenfilename(filetypes=[('SQLite database','*.sqlite3 *.db')]);
        if p and messagebox.askyesno('Confirm restore','Replace current records with this backup? A safety backup will be created first.'):
            try:self.store.restore(p); messagebox.showinfo('Restore complete','Backup restored successfully.'); self.show('Dashboard')
            except Exception as e:messagebox.showerror('Restore failed',str(e))
    def close(self): self.store.close(); self.destroy()

if __name__=='__main__':
    try: ERP().mainloop()
    except Exception as exc:
        try: messagebox.showerror('BALVI ERP could not start',f'An error occurred. Details: {exc}')
        except Exception: pass
        raise
