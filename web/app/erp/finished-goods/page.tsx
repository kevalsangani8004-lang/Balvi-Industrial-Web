import { createClient } from "@/lib/supabase/server";
import { BALVI_COMPANY_ID } from "@/lib/company";
import { ChoiceField, DataTable, ErrorNotice, Field, Hidden, Metric, Notice, PageHeader, Panel, formatNumber, stockBadge } from "@/components/ui";
import { postFinishedInward, reverseFinishedInward, saveFinishedProduct, setMasterActive } from "@/app/erp/actions";
import { CsvDownload } from "@/components/csv-download";
import { PrintButton } from "@/components/print-export";

type Row=Record<string,string|number|boolean|null|undefined>;
const today=new Date().toISOString().slice(0,10);
function ProductForm({item}:{item?:Row}){
  return <form action={saveFinishedProduct} className="form-stack">{item?.id&&<Hidden name="id" value={String(item.id)}/>}<div className="form-grid">
    {item?<Field label="Product code" name="code" required readOnly defaultValue={item.code}/>:<Field label="Product code" name="code" readOnly defaultValue="Generated automatically"/>}
    <Field label="Product name" name="name" required defaultValue={item?.name}/>
    <Field label="Category" name="category" defaultValue={item?.category}/><Field label="Part number" name="part_no" defaultValue={item?.part_no}/>
    <Field label="Revision" name="revision" defaultValue={item?.revision}/><Field label="Material grade" name="material_grade" defaultValue={item?.material_grade}/>
    <Field label="Specification / dimensions" name="dimensions" defaultValue={item?.dimensions}/><Field label="Unit" name="unit" required defaultValue={item?.unit}/>
    <Field label="Weight per piece" name="weight_per_piece" type="number" min="0" step="0.000001" defaultValue={item?.weight_per_piece}/>
    <Field label="Minimum stock" name="min_stock" type="number" min="0" step="0.000001" defaultValue={item?.min_stock??0}/>
    <Field label="Ownership" name="ownership" options={["Company","Customer"]} defaultValue={item?.ownership??"Company"}/><Field label="Owner / customer" name="owner_party" defaultValue={item?.owner_party}/>
    <Field label="Location" name="location" defaultValue={item?.location}/><Field label="Description" name="description" defaultValue={item?.description}/><Field label="Remarks" name="remarks" defaultValue={item?.remarks}/>
  </div><button className="button primary" type="submit">{item?"Save product changes":"Add finished product"}</button></form>;
}

export default async function FinishedGoodsPage({searchParams}:{searchParams:Promise<{error?:string;saved?:string}>}){
  const params=await searchParams;const supabase=await createClient();
  const [{data:products,error:productError},{data:transactions,error:txError},{data:canDeactivate}]=await Promise.all([
    supabase.from("finished_products").select("*").eq("company_id",BALVI_COMPANY_ID).order("code").limit(2000),
    supabase.from("finished_stock_transactions").select("*").eq("company_id",BALVI_COMPANY_ID).order("tx_date",{ascending:false}).limit(5000),
    supabase.rpc("balvi_has_permission" as never,{p_company_id:BALVI_COMPANY_ID,p_permission_key:"finished.delete"} as never),
  ]);
  const {data:canReverse}=await supabase.rpc("balvi_has_permission" as never,{p_company_id:BALVI_COMPANY_ID,p_permission_key:"finished.delete"} as never);
  const list=(products??[]) as Row[];const txs=(transactions??[]) as Row[];const balances=new Map<string,number>();
  for(const t of txs){const key=`${t.product_id}|${t.ownership}|${t.owner_party??""}`;balances.set(key,(balances.get(key)??0)+Number(t.direction??0)*Number(t.quantity??0));}
  const rows:Row[]=list.map((p):Row=>({...p,balance:balances.get(`${p.id}|${p.ownership}|${p.owner_party??""}`)??0}));
  const choices=rows.filter(p=>p.active===true).map(p=>({value:String(p.id),label:`${p.code} · ${p.name}`}));const token=crypto.randomUUID();
  return <>
    <PageHeader eyebrow="PRODUCT CONTROL" title="Finished Goods" description="Manage product master data, record finished inward, and review calculated stock by ownership." actions={<><CsvDownload filename="BIC_Finished_Products.csv" rows={rows as unknown as Record<string,unknown>[]}/><CsvDownload filename="BIC_Finished_Stock_Activity.csv" rows={txs as unknown as Record<string,unknown>[]}/><PrintButton/></>}/>
    {params.error&&<ErrorNotice error={params.error}/ >}{params.saved&&<div className="notice info">Finished goods update saved and shared with the company.</div>}
    {(productError||txError)&&<Notice kind="warn">Some finished goods data could not be loaded: {(productError??txError)?.message}. Verify migrations and access permissions.</Notice>}
    <div className="kpi-row section-gap"><Metric label="Active products" value={rows.filter(p=>p.active===true).length}/><Metric label="Below minimum" value={rows.filter(p=>p.active===true&&Number(p.balance)<=Number(p.min_stock)).length} tone="warn"/><Metric label="Stock movements loaded" value={txs.length}/></div>
    <div className="split section-gap"><div>
      <Panel title="Finished product master" description="Set product identity, specification, unit, ownership and minimum stock. No bill-of-material workflow is included."><ProductForm/></Panel>
      <Panel title="Finished inward" description="Use inward for opening balances, purchases, returns and approved stock adjustments.">
        {choices.length?<form action={postFinishedInward} className="form-stack"><Hidden name="idempotency_key" value={token}/><div className="form-grid">
          <ChoiceField label="Product" name="product_id" choices={choices} required/><Field label="Date" name="tx_date" type="date" required defaultValue={today}/>
          <Field label="Quantity" name="quantity" type="number" min="0.000001" step="0.000001" required/><Field label="Ownership" name="ownership" options={["Company","Customer"]}/>
          <Field label="Owner / customer" name="owner_party"/><Field label="Party / supplier" name="party"/><Field label="Reference" name="reference"/>
          <Field label="Source" name="source" options={["Manual inward","Purchase","Customer return","Opening balance","Adjustment"]}/><Field label="Remarks" name="remarks"/>
        </div><button className="button primary" type="submit">Post finished inward</button></form>:<Notice kind="warn">Add a product before posting inward stock.</Notice>}
      </Panel>
    </div><div>
      <Panel title="Finished stock" description="Stock is calculated from production, inward and dispatch transactions."><DataTable rows={rows} columns={[
        {key:"code",label:"Code"},{key:"name",label:"Product"},{key:"part_no",label:"Part / rev",render:r=>`${r.part_no??"—"} / ${r.revision??"—"}`},
        {key:"balance",label:"Available",render:r=><b>{formatNumber(r.balance)} {String(r.unit??"")}</b>},{key:"ownership",label:"Owner type"},{key:"owner_party",label:"Owner"},
        {key:"status",label:"Status",render:r=>r.active!==true?<span className="tag warn">Inactive</span>:stockBadge(Number(r.balance),Number(r.min_stock))},
      ]} empty="No finished products found."/></Panel>
      <Panel title="Edit product details" description="Expand a product to update its master data."><div className="notice-list">{rows.map(p=><details key={String(p.id)} className="panel" style={{margin:0,padding:"12px 14px",boxShadow:"none"}}><summary style={{cursor:"pointer",fontWeight:700,fontSize:12}}>{p.code} · {p.name}{p.active===true?"":" · Inactive"}</summary><div className="divider"/><ProductForm item={p}/>{canDeactivate&&<form action={setMasterActive} className="button-row section-gap"><Hidden name="entity" value="finished_products"/><Hidden name="numeric_id" value={String(p.id)}/><Hidden name="active" value={p.active===true?"false":"true"}/><button className="button small" type="submit">{p.active===true?"Deactivate product":"Reactivate product"}</button></form>}</details>)}</div></Panel>
      <Panel title="Recent finished stock activity" description="Reversals append a linked stock movement and preserve the original transaction."><DataTable rows={txs.slice(0,100)} columns={[
        {key:"tx_date",label:"Date"},{key:"tx_no",label:"Reference"},{key:"product_id",label:"Product ID"},{key:"tx_type",label:"Activity"},
        {key:"quantity",label:"Quantity",render:r=>`${Number(r.direction)>0?"+":Number(r.direction)<0?"−":""}${formatNumber(r.quantity)} ${String(r.unit??"")}`},
        {key:"party",label:"Party"},{key:"reference",label:"Document"},
        ...(canReverse?[{key:"correction",label:"Correction",render:(r:Record<string,unknown>)=>r.tx_type==="Inward"&&r.direction===1&&!r.reverses_transaction_id&&!r.production_id&&!r.dispatch_id?<form action={reverseFinishedInward} className="button-row"><Hidden name="transaction_id" value={String(r.id)}/><Hidden name="idempotency_key" value={crypto.randomUUID()}/><input name="reason" aria-label="Reason for reversal" placeholder="Reason" required style={{width:100,padding:6,fontSize:10}}/><button className="button small" type="submit">Reverse</button></form>:r.reverses_transaction_id?<span className="tag">Reversal</span>:"—"}] as const:[]),
      ]} empty="No finished goods activity yet."/></Panel>
    </div></div>
  </>;
}
