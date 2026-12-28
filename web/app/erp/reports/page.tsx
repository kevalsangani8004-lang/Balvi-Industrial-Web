import { createClient } from "@/lib/supabase/server";
import { BALVI_COMPANY_ID } from "@/lib/company";
import { CsvDownload } from "@/components/csv-download";
import { DataTable, Field, Metric, Notice, PageHeader, Panel, formatNumber } from "@/components/ui";
import { PrintButton } from "@/components/print-export";
import { FinishedTabs } from "@/components/finished-tabs";

type Row=Record<string,string|number|boolean|null|undefined>;
const today=new Date().toISOString().slice(0,10);const defaultFrom=`${today.slice(0,8)}01`;
export default async function ReportsPage({searchParams}:{searchParams:Promise<{from?:string;to?:string}>}){
  const params=await searchParams;const from=params.from||defaultFrom;const to=params.to||today;const supabase=await createClient();
  const [{data:materials,error:mErr},{data:production,error:pErr},{data:dispatch,error:dErr},{data:finished,error:fErr},{data:due,error:cErr},{data:products}]=await Promise.all([
    supabase.from("material_transactions").select("*").eq("company_id",BALVI_COMPANY_ID).gte("transaction_date",from).lte("transaction_date",to).order("transaction_date",{ascending:false}).limit(5000),
    supabase.from("production_entries").select("*").eq("company_id",BALVI_COMPANY_ID).gte("production_date",from).lte("production_date",to).order("production_date",{ascending:false}).limit(3000),
    supabase.from("dispatch_entries").select("*").eq("company_id",BALVI_COMPANY_ID).gte("dispatch_date",from).lte("dispatch_date",to).order("dispatch_date",{ascending:false}).limit(3000),
    supabase.from("finished_stock_transactions").select("*").eq("company_id",BALVI_COMPANY_ID).gte("tx_date",from).lte("tx_date",to).order("tx_date",{ascending:false}).limit(5000),
    supabase.from("instruments").select("code,name,due_date,location,owner").eq("company_id",BALVI_COMPANY_ID).eq("active",true).lte("due_date",to).order("due_date").limit(2000),
    supabase.from("finished_products").select("id,code,name,unit").eq("company_id",BALVI_COMPANY_ID).eq("active",true).limit(2000),
  ]);
  const ms=(materials??[]) as Row[],ps=(production??[]) as Row[],ds=(dispatch??[]) as Row[],fs=(finished??[]) as Row[],cs=(due??[]) as Row[],prod=(products??[]) as Row[];
  const prodMap=new Map(prod.map(p=>[String(p.id),p]));
  const errors=[mErr,pErr,dErr,fErr,cErr].filter(Boolean);const prodReport=ps.map(p=>({...p,product_label:`${prodMap.get(String(p.product_id))?.code??"?"} · ${prodMap.get(String(p.product_id))?.name??"Unknown"}`}));
  const dispatchReport=ds.map(d=>({...d,product_label:`${prodMap.get(String(d.product_id))?.code??"?"} · ${prodMap.get(String(d.product_id))?.name??"Unknown"}`}));
  return <>
    <PageHeader eyebrow="MANAGEMENT INFORMATION" title="Reports" description="Review stock movements, accepted and rejected production, dispatches, and calibration due dates." actions={<><CsvDownload filename={`balvi-report-${from}-${to}.csv`} rows={[...prodReport,...dispatchReport]}/><PrintButton/></>}/>
    <FinishedTabs/>
    <Panel title="Report period" description="Choose the date range for operational reports."><form method="get" className="form-grid" style={{alignItems:"end"}}><Field label="From" name="from" type="date" defaultValue={from}/><Field label="To" name="to" type="date" defaultValue={to}/><button className="button primary" type="submit">Apply dates</button></form></Panel>
    {errors.length>0&&<Notice kind="warn">One or more reports could not load because of database permissions or a missing migration. Open each report again after applying all migrations.</Notice>}
    <div className="kpi-row section-gap"><Metric label="Produced" value={formatNumber(ps.reduce((s,p)=>s+Number(p.quantity_produced??0),0))}/><Metric label="Accepted" value={formatNumber(ps.reduce((s,p)=>s+Number(p.accepted_quantity??0),0))}/><Metric label="Rejected" value={formatNumber(ps.reduce((s,p)=>s+Number(p.rejected_quantity??0),0))}/><Metric label="Dispatched" value={formatNumber(ds.reduce((s,d)=>s+Number(d.quantity??0),0))}/></div>
    <div className="section-gap"><Panel title="Production report" description={`${ps.length} production records between ${from} and ${to}.`}><DataTable rows={prodReport} columns={[
      {key:"production_date",label:"Date"},{key:"entry_no",label:"Entry"},{key:"product_label",label:"Product"},{key:"order_ref",label:"Order"},
      {key:"quantity_produced",label:"Produced",render:r=>formatNumber(r.quantity_produced)},{key:"accepted_quantity",label:"Accepted",render:r=>formatNumber(r.accepted_quantity)},{key:"rejected_quantity",label:"Rejected",render:r=>formatNumber(r.rejected_quantity)},{key:"customer",label:"Customer"},
    ]} empty="No production in this period."/></Panel></div>
    <div className="content-grid"><Panel title="Dispatch report" description="Customer shipments in selected period."><DataTable rows={dispatchReport} columns={[
      {key:"dispatch_date",label:"Date"},{key:"dispatch_no",label:"Dispatch"},{key:"product_label",label:"Product"},{key:"quantity",label:"Quantity",render:r=>formatNumber(r.quantity)},{key:"party",label:"Party"},{key:"challan",label:"Challan"},{key:"vehicle",label:"Vehicle"},
    ]} empty="No dispatch records in this period."/></Panel>
    <Panel title="Calibration due by selected end date" description="Includes overdue instruments and upcoming calibration dates through the end date."><DataTable rows={cs.map(c=>({...c,cal_status:String(c.due_date)<today?"Overdue":"Upcoming"}))} columns={[
      {key:"code",label:"Code"},{key:"name",label:"Instrument"},{key:"due_date",label:"Due date"},{key:"location",label:"Location"},{key:"owner",label:"Responsible"},{key:"cal_status",label:"Status"},
    ]} empty="No instrument due dates through this date."/></Panel></div>
    <Panel title="Raw material stock ledger" description={`Movement activity in the selected period (${ms.length} rows loaded).`} actions={<CsvDownload filename={`balvi-material-ledger-${from}-${to}.csv`} rows={ms}/> }><DataTable rows={ms} columns={[
      {key:"transaction_date",label:"Date"},{key:"batch_id",label:"Batch ID",render:r=>r.batch_id?<b>{String(r.batch_id)}</b>:"—"},{key:"material_id",label:"Material"},{key:"movement",label:"Movement"},{key:"quantity",label:"Quantity",render:r=>formatNumber(r.quantity)},{key:"party",label:"Party"},{key:"reference",label:"Reference"},{key:"source",label:"Source"},
    ]} empty="No material movements in this period."/></Panel>
    <Panel title="Finished stock activity" description={`${fs.length} finished stock movements in the selected period.`} actions={<CsvDownload filename={`balvi-finished-stock-${from}-${to}.csv`} rows={fs}/> }><DataTable rows={fs.map(t=>({...t,product_label:prodMap.get(String(t.product_id))?.code??t.product_id}))} columns={[
      {key:"tx_date",label:"Date"},{key:"tx_no",label:"Reference"},{key:"product_label",label:"Product"},{key:"tx_type",label:"Activity"},{key:"direction",label:"Direction"},{key:"quantity",label:"Quantity",render:r=>formatNumber(r.quantity)},{key:"party",label:"Party"},
    ]} empty="No finished stock activity in this period."/></Panel>
  </>;
}

