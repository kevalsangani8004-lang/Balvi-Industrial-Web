import { createClient } from "@/lib/supabase/server";
import { BALVI_COMPANY_ID } from "@/lib/company";
import { ChoiceField, DataTable, ErrorNotice, Field, Hidden, Metric, Notice, PageHeader, Panel, formatNumber } from "@/components/ui";
import { postDispatch, reverseDispatchEntry } from "@/app/erp/actions";
import { CsvDownload } from "@/components/csv-download";
import { PrintButton } from "@/components/print-export";
import { FinishedTabs } from "@/components/finished-tabs";

type Row=Record<string,string|number|boolean|null|undefined>;
const today=new Date().toISOString().slice(0,10);

export default async function DispatchPage({searchParams}:{searchParams:Promise<{error?:string;saved?:string}>}){
  const params=await searchParams;const supabase=await createClient();
  const [{data:products,error:productError},{data:transactions,error:txError},{data:dispatches,error:dispatchError}]=await Promise.all([
    supabase.from("finished_products").select("id,code,name,unit,ownership,owner_party").eq("company_id",BALVI_COMPANY_ID).eq("active",true).order("code").limit(2000),
    supabase.from("finished_stock_transactions").select("product_id,ownership,owner_party,direction,quantity").eq("company_id",BALVI_COMPANY_ID).limit(5000),
    supabase.from("dispatch_entries").select("*").eq("company_id",BALVI_COMPANY_ID).order("dispatch_date",{ascending:false}).limit(1000),
  ]);
  const {data:canReverse}=await supabase.rpc("balvi_has_permission" as never,{p_company_id:BALVI_COMPANY_ID,p_permission_key:"dispatch.reverse"} as never);
  const ps=(products??[]) as Row[];const txs=(transactions??[]) as Row[];const ds=(dispatches??[]) as Row[];
  const stock=new Map<string,number>();for(const t of txs){const key=`${t.product_id}|${t.ownership}|${t.owner_party??""}`;stock.set(key,(stock.get(key)??0)+Number(t.direction??0)*Number(t.quantity??0));}
  const choices=ps.map(p=>{const key=`${p.id}|${p.ownership}|${p.owner_party??""}`;return {value:String(p.id),label:`${p.code} · ${p.name} — ${formatNumber(stock.get(key)??0)} ${p.unit} available`};});
  const productMap=new Map(ps.map(p=>[String(p.id),p]));
  return <>
    <PageHeader eyebrow="OUTBOUND LOGISTICS" title="Dispatch" description="Record customer dispatches with ownership checks and stock validation at commit time." actions={<><CsvDownload filename="BIC_Dispatch_Register.csv" rows={ds as unknown as Record<string,unknown>[]}/><PrintButton/></>}/>
    <FinishedTabs/>
    {params.error&&<ErrorNotice error={params.error}/ >}{params.saved&&<div className="notice info">Dispatch saved. Finished stock and the dispatch register were updated atomically.</div>}
    {(productError||txError||dispatchError)&&<Notice kind="warn">Some dispatch data could not be loaded: {(productError??txError??dispatchError)?.message}.</Notice>}
    <div className="kpi-row section-gap"><Metric label="Dispatch records" value={ds.length}/><Metric label="Units dispatched (loaded)" value={formatNumber(ds.reduce((s,d)=>s+Number(d.quantity??0),0))}/><Metric label="Available products" value={choices.length}/></div>
    <div className="operation-workspace section-gap"><div><Panel title="New dispatch" description="The database checks available stock after locking the selected product; simultaneous dispatches cannot overspend stock.">
      {choices.length?<form action={postDispatch} className="form-stack"><Hidden name="idempotency_key" value={crypto.randomUUID()}/><div className="form-grid">
        <Field label="Dispatch date" name="dispatch_date" type="date" defaultValue={today} required/><ChoiceField label="Product / available stock" name="product_id" choices={choices} required/>
        <Field label="Quantity" name="quantity" type="number" min="0.000001" step="0.000001" required/><Field label="Ownership" name="ownership" options={["Company","Customer"]}/>
        <Field label="Owner / customer stock owner" name="owner_party"/><Field label="Dispatch party" name="party" required/><Field label="Order reference" name="order_ref"/>
        <Field label="Challan / invoice" name="challan"/><Field label="Vehicle" name="vehicle"/><Field label="Destination" name="destination"/>
        <Field label="Authorized by" name="authorized_by"/><Field label="Authorization reason" name="authorization_reason"/><Field label="Remarks" name="remarks"/>
      </div><button className="button primary" type="submit">Commit dispatch</button></form>:<Notice kind="warn">No finished products are registered.</Notice>}
    </Panel></div><div>
      <Panel title="Dispatch register" description="Recent customer shipments."><DataTable searchPlaceholder="Search records…" rows={ds.map(d=>({...d,product_label:`${productMap.get(String(d.product_id))?.code??"?"} · ${productMap.get(String(d.product_id))?.name??"Unknown product"}`}))} columns={[
        {key:"dispatch_date",label:"Date"},{key:"dispatch_no",label:"Dispatch"},{key:"product_label",label:"Product"},{key:"quantity",label:"Quantity",render:r=>`${formatNumber(r.quantity)} ${String(r.unit??"")}`},
        {key:"party",label:"Party"},{key:"order_ref",label:"Order"},{key:"challan",label:"Challan"},{key:"vehicle",label:"Vehicle"},{key:"authorized_by",label:"Authorized by"},
        {key:"status",label:"Status",render:r=>r.reversed_at?<span className="tag warn">Reversed</span>:<span className="tag good">Posted</span>},
        ...(canReverse?[{key:"correction",label:"Correction",render:(r:Record<string,unknown>)=>!r.reversed_at?<form action={reverseDispatchEntry} className="button-row"><Hidden name="dispatch_id" value={String(r.id)}/><Hidden name="idempotency_key" value={crypto.randomUUID()}/><input name="reason" aria-label="Reason for reversal" placeholder="Reason" required style={{width:100,padding:6,fontSize:10}}/><button className="button small" type="submit">Reverse</button></form>:"—"}] as const:[]),
      ]} empty="No dispatches have been posted."/></Panel>
      <Panel title="Available stock by owner" description="Company and customer-owned balances are validated separately."><DataTable searchPlaceholder="Search records…" rows={ps.map(p=>({...p,available:stock.get(`${p.id}|${p.ownership}|${p.owner_party??""}`)??0}))} columns={[
        {key:"code",label:"Code"},{key:"name",label:"Product"},{key:"ownership",label:"Type"},{key:"owner_party",label:"Owner"},{key:"available",label:"Available",render:r=><b>{formatNumber(r.available)} {String(r.unit??"")}</b>},
      ]} empty="No products are registered."/></Panel>
      <Panel title="Dispatch integrity" description="Validation rules"><div className="notice-list"><Notice>Product ownership must match the registered owner. Dispatching against another customer’s consignment is rejected.</Notice><Notice>Authorized corrections append a finished-stock receipt and mark the original dispatch reversed. The audit trail is preserved.</Notice></div></Panel>
    </div></div>
  </>;
}

