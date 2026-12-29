import { createClient } from "@/lib/supabase/server";
import { BALVI_COMPANY_ID } from "@/lib/company";
import { RawConsumptionEditor, QuantityCalculator } from "@/components/production-inputs";
import { ProductionQrBoxField } from "@/components/production-qr-option";
import { ChoiceField, DataTable, ErrorNotice, Field, Hidden, Metric, Notice, PageHeader, Panel, formatNumber } from "@/components/ui";
import { postProduction, reverseProductionEntry } from "@/app/erp/actions";
import { CsvDownload } from "@/components/csv-download";
import { PrintButton } from "@/components/print-export";
import { FinishedTabs } from "@/components/finished-tabs";

type Row=Record<string,string|number|boolean|null|undefined>;
const today=new Date().toISOString().slice(0,10);

export default async function ProductionPage({searchParams}:{searchParams:Promise<{error?:string;saved?:string;warning?:string}>}){
  const params=await searchParams;const supabase=await createClient();
  const [{data:products,error:productError},{data:materials,error:materialError},{data:entries,error:entryError},{data:consumptions},{data:boxes}]=await Promise.all([
    supabase.from("finished_products").select("id,code,name,unit,ownership,owner_party").eq("company_id",BALVI_COMPANY_ID).eq("active",true).order("code").limit(2000),
    supabase.from("materials").select("id,code,name,unit").eq("company_id",BALVI_COMPANY_ID).eq("active",true).order("code").limit(2000),
    supabase.from("production_entries").select("*").eq("company_id",BALVI_COMPANY_ID).order("production_date",{ascending:false}).limit(1000),
    supabase.from("raw_consumptions").select("production_id,material_id,quantity,unit").eq("company_id",BALVI_COMPANY_ID).limit(3000),
    supabase.from("warehouse_boxes").select("id,name,location").eq("company_id",BALVI_COMPANY_ID).eq("active",true).order("name").limit(1000),
  ]);
  const {data:canReverse}=await supabase.rpc("balvi_has_permission" as never,{p_company_id:BALVI_COMPANY_ID,p_permission_key:"production.reverse"} as never);
  const ps=(products??[]) as Row[];const ms=(materials??[]) as Row[];const list=(entries??[]) as Row[];const cons=(consumptions??[]) as Row[];
  const productMap=new Map(ps.map(p=>[String(p.id),p]));const materialMap=new Map(ms.map(m=>[String(m.id),m]));
  const choices=ps.map(p=>({value:String(p.id),label:`${p.code} · ${p.name}`}));const token=crypto.randomUUID();
  const consumedByProduction=new Map<string,string[]>();for(const c of cons){const a=consumedByProduction.get(String(c.production_id))??[];a.push(`${materialMap.get(String(c.material_id))?.code??c.material_id}: ${formatNumber(c.quantity)} ${c.unit}`);consumedByProduction.set(String(c.production_id),a);}
  return <>
    <PageHeader eyebrow="SHOP FLOOR" title="Production" description="Post output, record rejected quantity and actual raw material consumption, then review production history." actions={<><CsvDownload filename="BIC_Production_Report.csv" rows={list as unknown as Record<string,unknown>[]}/><PrintButton/></>}/>
    <FinishedTabs/>
    {params.error&&<ErrorNotice error={params.error}/ >}{params.warning&&<Notice kind="warn">{params.warning}</Notice>}{params.saved&&<div className="notice info">Production posted. Accepted quantity and stock movements were committed together.</div>}
    {(productError||materialError||entryError)&&<Notice kind="warn">Some production data could not be loaded: {(productError??materialError??entryError)?.message}.</Notice>}
    <div className="kpi-row section-gap"><Metric label="Production entries" value={list.length}/><Metric label="Accepted units loaded" value={formatNumber(list.reduce((s,e)=>s+Number(e.accepted_quantity??0),0))}/><Metric label="Rejected units loaded" value={formatNumber(list.reduce((s,e)=>s+Number(e.rejected_quantity??0),0))}/></div>
    <div className="operation-workspace section-gap"><div><Panel title="Production entry" description="Accepted output is calculated as produced quantity minus rejected quantity. All consumption and finished stock updates are atomic.">
      {choices.length?<form action={postProduction} className="form-stack"><Hidden name="idempotency_key" value={token}/><div className="form-grid">
        <Field label="Production date" name="production_date" type="date" defaultValue={today} required/><ChoiceField label="Product" name="product_id" choices={choices} required/>
        <Field label="Planned quantity" name="planned_quantity" type="number" min="0" step="0.000001" defaultValue={0}/><QuantityCalculator/>
        <Field label="Ownership" name="ownership" options={["Company","Customer"]}/><Field label="Owner / customer" name="owner_party"/>
        <Field label="Order / job reference" name="order_ref"/><Field label="Customer" name="customer"/><Field label="Department" name="department"/>
        <Field label="Machine" name="machine"/><Field label="Operator" name="operator"/><Field label="Remarks" name="remarks"/>
        <ProductionQrBoxField boxes={(boxes??[]).map(b=>({id:String(b.id),name:String(b.name),location:String(b.location??"")}))}/>
        <RawConsumptionEditor materials={ms.map(m=>({id:String(m.id),label:`${m.code} · ${m.name}`,unit:String(m.unit)}))}/>
      </div><button className="button primary" type="submit">Post production</button></form>:<Notice kind="warn">Create a finished product before recording production.</Notice>}
    </Panel></div><div>
      <Panel title="Production history" description="Recent entries and their accepted/rejected calculation."><DataTable searchPlaceholder="Search records…" rows={list.map(e=>({...e,product_label:`${productMap.get(String(e.product_id))?.code??"?"} · ${productMap.get(String(e.product_id))?.name??"Unknown product"}`,raw_lines:(consumedByProduction.get(String(e.id))??[]).join(" · ")}))} columns={[
        {key:"production_date",label:"Date"},{key:"entry_no",label:"Entry"},{key:"product_label",label:"Product"},{key:"order_ref",label:"Order"},
        {key:"quantity_produced",label:"Produced",render:r=>`${formatNumber(r.quantity_produced)} ${String(r.unit??"")}`},{key:"accepted_quantity",label:"Accepted",render:r=>formatNumber(r.accepted_quantity)},
        {key:"rejected_quantity",label:"Rejected",render:r=>formatNumber(r.rejected_quantity)},{key:"customer",label:"Customer"},{key:"raw_lines",label:"Raw consumption"},
        {key:"status",label:"Status",render:r=>r.reversed_at?<span className="tag warn">Reversed</span>:<span className="tag good">Posted</span>},
        ...(canReverse?[{key:"correction",label:"Correction",render:(r:Record<string,unknown>)=>!r.reversed_at?<form action={reverseProductionEntry} className="button-row"><Hidden name="production_id" value={String(r.id)}/><Hidden name="idempotency_key" value={crypto.randomUUID()}/><input name="reason" aria-label="Reason for reversal" placeholder="Reason" required style={{width:100,padding:6,fontSize:10}}/><button className="button small" type="submit">Reverse</button></form>:"—"}] as const:[]),
      ]} empty="No production entries have been posted."/></Panel>
      <Panel title="Posting controls" description="Data integrity safeguards"><div className="notice-list"><Notice>Stock movements are committed with the production record in one database transaction. If any required material is short, the whole entry is rejected.</Notice><Notice>Authorized corrections append a production reversal, restore consumed raw materials, and preserve the original record. Reversal is blocked when finished stock has already been dispatched or consumed.</Notice></div></Panel>
    </div></div>
  </>;
}

