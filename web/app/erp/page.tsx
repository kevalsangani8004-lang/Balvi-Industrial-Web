import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { BALVI_COMPANY_ID } from "@/lib/company";
import { PrintButton } from "@/components/print-export";
import { CsvDownload } from "@/components/csv-download";

export default async function DashboardPage() {
  const supabase = await createClient();
  const [materials, transactions, instruments, products, productions, dispatches, finishedTx] = await Promise.all([
    supabase.from("materials").select("id,opening_quantity,minimum_quantity").eq("company_id", BALVI_COMPANY_ID).eq("active", true).limit(2000),
    supabase.from("material_transactions").select("material_id,movement,quantity").eq("company_id", BALVI_COMPANY_ID).limit(10000),
    supabase.from("instruments").select("id,due_date").eq("company_id", BALVI_COMPANY_ID).eq("active", true).limit(2000),
    supabase.from("finished_products").select("id,min_stock").eq("company_id", BALVI_COMPANY_ID).eq("active", true).limit(2000),
    supabase.from("production_entries").select("accepted_quantity,rejected_quantity").eq("company_id", BALVI_COMPANY_ID).limit(10000),
    supabase.from("dispatch_entries").select("quantity").eq("company_id", BALVI_COMPANY_ID).limit(10000),
    supabase.from("finished_stock_transactions").select("product_id,direction,quantity").eq("company_id", BALVI_COMPANY_ID).limit(10000),
  ]);
  const movementByMaterial = new Map<string,number>();
  for (const tx of transactions.data ?? []) {
    const id=String(tx.material_id);
    movementByMaterial.set(id,(movementByMaterial.get(id)??0)+(tx.movement==="Inward"?Number(tx.quantity??0):-Number(tx.quantity??0)));
  }
  let lowCount=0,totalStock=0;
  for (const material of materials.data ?? []) {
    const stock=Number(material.opening_quantity??0)+(movementByMaterial.get(String(material.id))??0);
    totalStock+=stock;
    if(stock<=Number(material.minimum_quantity??0)) lowCount++;
  }
  const today=new Date(), in30=new Date(today); in30.setDate(today.getDate()+30);
  let overdue=0,dueSoon=0;
  for(const instrument of instruments.data??[]) {
    if(!instrument.due_date) continue;
    const due=new Date(String(instrument.due_date));
    if(due<today) overdue++; else if(due<=in30) dueSoon++;
  }
  const finishedBalances=new Map<string,number>();
  for(const tx of finishedTx.data??[]) {
    const id=String(tx.product_id);
    finishedBalances.set(id,(finishedBalances.get(id)??0)+Number(tx.direction??0)*Number(tx.quantity??0));
  }
  const lowFinished=(products.data??[]).filter((p)=>(finishedBalances.get(String(p.id))??0)<=Number(p.min_stock??0)).length;
  const accepted=(productions.data??[]).reduce((sum,row)=>sum+Number(row.accepted_quantity??0),0);
  const rejected=(productions.data??[]).reduce((sum,row)=>sum+Number(row.rejected_quantity??0),0);
  const dispatched=(dispatches.data??[]).reduce((sum,row)=>sum+Number(row.quantity??0),0);
  const cards=[
    ["Material Items",materials.data?.length??0,"/erp/materials","Unique material records"],
    ["Total Stock Quantity",totalStock,"/erp/ledger","Calculated stock by material"],
    ["Low Stock Alerts",lowCount,"/erp/materials","At or below reorder level"],
    ["Transactions",transactions.data?.length??0,"/erp/transactions","Inward and outward entries"],
    ["Overdue Calibration",overdue,"/erp/calibration","Click to review instruments"],
    ["Calibration Due Soon",dueSoon,"/erp/calibration","Due within 30 days"],
  ];
  const finishedCards=[
    ["Finished Products",products.data?.length??0,"Finished product master"],
    ["Accepted Production",accepted,"All production entries"],
    ["Finished Goods Dispatched",dispatched,"All dispatch entries"],
    ["Low Stock Products",lowFinished,"At or below minimum stock"],
  ];
  return <>
    <div className="page-heading"><div><p className="eyebrow">COMPANY OVERVIEW</p><h1>Overview</h1><p className="muted">Live view of your material inventory</p></div><div className="top-actions"><span className="live-pill"><span className="status-dot" />Connected</span><CsvDownload filename="BIC_Inventory_Dashboard.csv" rows={cards.map(([label,value,,detail])=>({metric:String(label),value,detail:String(detail)})) as Record<string,unknown>[]}/><PrintButton/></div></div>
    <section className="stats-grid">{cards.map(([label,value,href,detail])=><Link href={String(href)} className="stat-card" key={String(label)}><span className="stat-detail">{String(label)}</span><strong>{String(value)}</strong><span>{String(detail)}</span></Link>)}</section>
    <section className="panel"><div className="panel-head"><div><h2>Finished Goods Overview</h2><p className="muted">Finished production, dispatch and stock alerts</p></div></div><div className="stats-grid">{finishedCards.map(([label,value,detail])=><div className="stat-card" key={String(label)}><span className="stat-detail">{String(label)}</span><strong>{String(value)}</strong><span>{String(detail)}</span></div>)}</section>
    <section className="content-grid"><article className="panel"><div className="panel-head"><div><h2>Getting Started</h2></div></div><div className="notice info">Start by adding your materials in <b>Materials Master</b>. Then record every purchase/receipt as <b>Inward</b> and every issue/dispatch/use as <b>Outward</b>. Current stock is calculated automatically.</div><div className="quick-links"><Link href="/erp/materials">Add first material <span>→</span></Link><Link href="/erp/transactions">Record stock movement <span>→</span></Link><Link href="/erp/settings">Set up backup <span>→</span></Link><Link href="/erp/calibration">Review calibrations <span>→</span></Link></div></article><article className="panel"><div className="panel-head"><div><h2>Quick Links</h2><p className="muted">Frequently used ERP views.</p></div></div><div className="quick-links"><Link href="/erp/ledger">Open stock ledger <span>→</span></Link><Link href="/erp/reports">Open reports <span>→</span></Link><Link href="/erp/manual">Open user manual <span>→</span></Link><Link href="/erp/finished-goods">Finished goods <span>→</span></Link></div></article></section>
  </>;
}
