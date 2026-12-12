import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { BALVI_COMPANY_ID } from "@/lib/company";
import { CsvDownload } from "@/components/csv-download";
import { PrintButton } from "@/components/print-export";

export default async function DashboardPage({searchParams}:{searchParams:Promise<{from?:string;to?:string}>}) {
  const params=await searchParams;
  const today=new Date();
  const todayText=today.toISOString().slice(0,10);
  const monthStart=`${todayText.slice(0,8)}01`;
  const from=params.from||monthStart;
  const to=params.to||todayText;
  const supabase=await createClient();
  const [materials,transactions,instruments,products,productions,dispatches,finishedTx] = await Promise.all([
    supabase.from("materials").select("id,code,name,unit,opening_quantity,minimum_quantity").eq("company_id",BALVI_COMPANY_ID).eq("active",true).limit(2000),
    supabase.from("material_transactions").select("material_id,movement,quantity,transaction_date,party,reference").eq("company_id",BALVI_COMPANY_ID).order("transaction_date",{ascending:false}).limit(5000),
    supabase.from("instruments").select("id,due_date").eq("company_id",BALVI_COMPANY_ID).eq("active",true).limit(2000),
    supabase.from("finished_products").select("id,code,name,min_stock").eq("company_id",BALVI_COMPANY_ID).eq("active",true).limit(2000),
    supabase.from("production_entries").select("accepted_quantity,rejected_quantity,production_date").eq("company_id",BALVI_COMPANY_ID).gte("production_date",from).lte("production_date",to).limit(10000),
    supabase.from("dispatch_entries").select("quantity,dispatch_date").eq("company_id",BALVI_COMPANY_ID).gte("dispatch_date",from).lte("dispatch_date",to).limit(10000),
    supabase.from("finished_stock_transactions").select("product_id,direction,quantity").eq("company_id",BALVI_COMPANY_ID).limit(10000),
  ]);
  const movementByMaterial=new Map<string,number>();
  for(const tx of transactions.data??[]){
    const id=String(tx.material_id);
    movementByMaterial.set(id,(movementByMaterial.get(id)??0)+(tx.movement==="Inward"?Number(tx.quantity??0):-Number(tx.quantity??0)));
  }
  let lowCount=0,totalStock=0;
  const lowRows=[];
  for(const material of materials.data??[]){
    const stock=Number(material.opening_quantity??0)+(movementByMaterial.get(String(material.id))??0);
    totalStock+=stock;
    if(stock<=Number(material.minimum_quantity??0)){
      lowCount++;
      lowRows.push(material);
    }
  }
  let overdue=0,dueSoon=0,in30=new Date(today); in30.setDate(in30.getDate()+30);
  for(const instrument of instruments.data??[]){
    if(!instrument.due_date) continue;
    const due=new Date(`${instrument.due_date}T00:00:00`);
    if(due<today) overdue++; else if(due<=in30) dueSoon++;
  }
  const balances=new Map<string,number>();
  for(const tx of finishedTx.data??[]){
    const id=String(tx.product_id);
    balances.set(id,(balances.get(id)??0)+Number(tx.direction??0)*Number(tx.quantity??0));
  }
  const lowFinished=(products.data??[]).filter(p=>(balances.get(String(p.id))??0)<=Number(p.min_stock??0)).length;
  const outFinished=(products.data??[]).filter(p=>(balances.get(String(p.id))??0)<=0).length;
  const accepted=(productions.data??[]).reduce((s,r)=>s+Number(r.accepted_quantity??0),0);
  const rejected=(productions.data??[]).reduce((s,r)=>s+Number(r.rejected_quantity??0),0);
  const dispatched=(dispatches.data??[]).reduce((s,r)=>s+Number(r.quantity??0),0);
  const cards=[
    ["Material Items",materials.data?.length??0,"/erp/materials","Unique material records"],
    ["Total Stock Quantity",totalStock,"/erp/ledger","Sum of listed quantities (mixed units)"],
    ["Low Stock Alerts",lowCount,"/erp/materials","At or below reorder level"],
    ["Transactions",transactions.data?.length??0,"/erp/transactions","Inward and outward entries"],
    ["Overdue Calibration",overdue,"/erp/calibration","Click to review instruments"],
    ["Calibration Due Soon",dueSoon,"/erp/calibration","Due within 30 days"],
  ];
  const finishedCards=[
    ["Finished Products",products.data?.length??0,"Finished products"],
    ["Accepted Production",accepted,"Selected period"],
    ["Finished Goods Dispatched",dispatched,"Selected period"],
    ["Low Stock Products",lowFinished,"Below minimum"],
    ["Out of Stock Products",outFinished,"Zero or negative stock"],
    ["Rejected Quantity",rejected,"Selected period"],
  ];
  const materialMap=new Map((materials.data??[]).map(m=>[String(m.id),m]));
  const recent=(transactions.data??[]).slice(0,8);
  return <>
    <div className="page-heading">
      <div><p className="eyebrow">COMPANY OVERVIEW</p><h1>Overview</h1><p className="muted">Live view of your material inventory</p></div>
      <div className="top-actions">
        <CsvDownload filename={`BIC_Dashboard_${todayText}.csv`} rows={cards.map(([label,value,,detail])=>({metric:String(label),value,detail:String(detail)})) as Record<string,unknown>[]}/>
        <PrintButton/>
      </div>
    </div>
    <section className="stats-grid">
      {cards.map(([label,value,href,detail])=><Link href={String(href)} className="stat-card" key={String(label)}><span className="stat-detail">{String(label)}</span><strong>{typeof value==="number"?value.toLocaleString("en-IN",{maximumFractionDigits:3}):String(value)}</strong><span>{String(detail)}</span></Link>)}
    </section>
    <section className="panel finished-overview">
      <div className="panel-head">
        <div><h2>Finished Goods Overview</h2><p className="muted">Finished production, dispatch and stock alerts</p></div>
        <form className="finished-date-range" method="get">
          <input name="from" type="date" defaultValue={from} aria-label="Finished goods period start"/>
          <input name="to" type="date" defaultValue={to} aria-label="Finished goods period end"/>
        </form>
      </div>
      <div className="stats-grid finished-stats">
        {finishedCards.map(([label,value,detail])=><div className="stat-card" key={String(label)}><span className="stat-detail">{String(label)}</span><strong>{typeof value==="number"?value.toLocaleString("en-IN",{maximumFractionDigits:3}):String(value)}</strong><span>{String(detail)}</span></div>)}
      </div>
    </section>
    <section className="dashboard-split">
      <article className="panel"><div className="panel-head"><div><h2>Low Stock / Reorder Alerts</h2></div></div>
        {lowRows.length?<div className="table-wrap"><table><thead><tr><th>Code</th><th>Material</th><th>Balance</th><th>Reorder</th></tr></thead><tbody>{lowRows.slice(0,10).map(m=><tr key={String(m.id)}><td>{String(m.code)}</td><td>{String(m.name)}</td><td>{String((movementByMaterial.get(String(m.id))??0)+Number(m.opening_quantity??0))}</td><td>{String(m.minimum_quantity)}</td></tr>)}</tbody></table></div>:<div className="empty-state">No low-stock alerts. Add materials and set reorder levels to enable alerts.</div>}
      </article>
      <article className="panel"><div className="panel-head"><div><h2>Recent Stock Movements</h2></div></div>
        {recent.length?<div className="table-wrap"><table><thead><tr><th>Date</th><th>Movement</th><th>Material</th><th>Quantity</th><th>Reference</th></tr></thead><tbody>{recent.map((tx,i)=><tr key={i}><td>{String(tx.transaction_date)}</td><td>{String(tx.movement)}</td><td>{String(materialMap.get(String(tx.material_id))?.name??tx.material_id)}</td><td>{String(tx.quantity)}</td><td>{String(tx.reference||"—")}</td></tr>)}</tbody></table></div>:<div className="empty-state">No stock movements recorded yet.</div>}
        <div className="quick-links dashboard-quick"><Link href="/erp/transactions">Record movement <span>→</span></Link><Link href="/erp/ledger">Open stock ledger <span>→</span></Link></div>
      </article>
    </section>
    <section className="panel getting-started"><div className="panel-head"><div><h2>Getting Started</h2></div></div><div className="notice info">Start by adding your materials in <b>Materials Master</b>. Then record every purchase/receipt as <b>Inward</b> and every issue/dispatch/use as <b>Outward</b>. Current stock is calculated automatically.</div><div className="quick-links desktop-quick"><Link href="/erp/materials">＋ Add first material</Link><Link href="/erp/transactions">⇄ Record stock movement</Link><Link href="/erp/settings">↧ Set up backup</Link><Link href="/erp/calibration">◷ Review calibrations</Link></div></section>
  </>;
}
