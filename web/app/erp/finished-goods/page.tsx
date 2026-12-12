import { createClient } from "@/lib/supabase/server";
import QRCode from "qrcode";
import { headers } from "next/headers";
import { BALVI_COMPANY_ID } from "@/lib/company";
import { ChoiceField, DataTable, ErrorNotice, Field, Hidden, Metric, Notice, PageHeader, Panel, formatNumber, stockBadge } from "@/components/ui";
import { postFinishedInward, reverseFinishedInward, saveFinishedProduct, setMasterActive, setWarehouseBoxActive } from "@/app/erp/actions";
import { CsvDownload } from "@/components/csv-download";
import { PrintButton } from "@/components/print-export";
import { WarehouseBoxEditor } from "@/components/warehouse-box-editor";
import { WarehouseCameraScanner } from "@/components/warehouse-qr";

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

export default async function FinishedGoodsPage({searchParams}:{searchParams:Promise<{error?:string;saved?:string;box?:string;tab?:string}>}) {
  const params=await searchParams;const supabase=await createClient();
  const [{data:products,error:productError},{data:transactions,error:txError},{data:canDeactivate},{data:boxes},{data:boxItems}]=await Promise.all([
    supabase.from("finished_products").select("*").eq("company_id",BALVI_COMPANY_ID).order("code").limit(2000),
    supabase.from("finished_stock_transactions").select("*").eq("company_id",BALVI_COMPANY_ID).order("tx_date",{ascending:false}).limit(5000),
    supabase.rpc("balvi_has_permission" as never,{p_company_id:BALVI_COMPANY_ID,p_permission_key:"finished.delete"} as never),
    supabase.from("warehouse_boxes").select("*").eq("company_id",BALVI_COMPANY_ID).order("name").limit(2000),
    supabase.from("warehouse_box_items").select("*").eq("company_id",BALVI_COMPANY_ID).limit(10000),
  ]);
  const {data:canReverse}=await supabase.rpc("balvi_has_permission" as never,{p_company_id:BALVI_COMPANY_ID,p_permission_key:"finished.delete"} as never);
  const list=(products??[]) as Row[];const txs=(transactions??[]) as Row[];const balances=new Map<string,number>();
  for(const t of txs){const key=`${t.product_id}|${t.ownership}|${t.owner_party??""}`;balances.set(key,(balances.get(key)??0)+Number(t.direction??0)*Number(t.quantity??0));}
  const rows:Row[]=list.map((p):Row=>({...p,balance:balances.get(`${p.id}|${p.ownership}|${p.owner_party??""}`)??0}));
  const choices=rows.filter(p=>p.active===true).map(p=>({value:String(p.id),label:`${p.code} · ${p.name}`}));const token=crypto.randomUUID();
  const requestHeaders=await headers();
  const proto=requestHeaders.get("x-forwarded-proto");
  const host=requestHeaders.get("x-forwarded-host")??requestHeaders.get("host");
  const deploymentOrigin=host?`${proto??"https"}://${host}`:"";
  const baseUrl=(process.env.NEXT_PUBLIC_SITE_URL??deploymentOrigin).replace(/\/$/,"");
  const boxRows=(boxes??[]);
  const boxItemRows=(boxItems??[]);
  const productOptions=list.filter(p=>p.active===true).map(p=>({id:Number(p.id),code:String(p.code),name:String(p.name),unit:String(p.unit||"PCS")}));
  const selectedBox=boxRows.find((box)=>String(box.id)===String(params.box??""));
  const selectedLines=selectedBox?boxItemRows.filter((item)=>item.box_id===selectedBox.id).map((item)=>({
    product_id:String(item.product_id??""),
    product_name:String(item.product_name),
    quantity:Number(item.quantity),
    unit:String(item.unit||""),
  })):[];
  const qrBoxes=await Promise.all(boxRows.map(async (box)=>{
    const payload=`${baseUrl}/erp/warehouse/scan?box=${encodeURIComponent(String(box.id))}`;
    return {...box,qr:await QRCode.toDataURL(payload,{width:220,margin:1,errorCorrectionLevel:"M"})};
  }));
  return <>
    <PageHeader eyebrow="PRODUCT CONTROL" title="Finished Product Management" description="Production, finished stock, dispatch, reports and QR box inventory." actions={<><WarehouseCameraScanner/><CsvDownload filename="BIC_Finished_Products.csv" rows={rows as unknown as Record<string,unknown>[]}/><CsvDownload filename="BIC_Finished_Stock_Activity.csv" rows={txs as unknown as Record<string,unknown>[]}/><PrintButton/></>}/>
    {params.error&&<ErrorNotice error={params.error}/ >}{params.saved&&<div className="notice info">Finished goods update saved and shared with the company.</div>}
    {(productError||txError)&&<Notice kind="warn">Some finished goods data could not be loaded: {(productError??txError)?.message}. Verify migrations and access permissions.</Notice>}
    <nav className="finished-tabs" aria-label="Finished product sections">
      <a className="active" href="/erp/finished-goods">Product Master</a>
      <a href="/erp/production">Production Entry</a>
      <a href="#finished-boxes">QR Boxes</a>
      <a href="#finished-stock">Finished Stock</a>
      <a href="/erp/production">Reject / Rejections</a>
      <a href="/erp/dispatch">Dispatch</a>
      <a href="#finished-history">Product History</a>
      <a href="/erp/reports">Production Reports</a>
    </nav>
    <div className="kpi-row section-gap"><Metric label="Active products" value={rows.filter(p=>p.active===true).length}/><Metric label="Below minimum" value={rows.filter(p=>p.active===true&&Number(p.balance)<=Number(p.min_stock)).length} tone="warn"/><Metric label="Stock movements loaded" value={txs.length}/></div>
    <section id="finished-boxes" className="section-gap">
      <div className="dashboard-split">
        <Panel title={selectedBox?"Edit QR box":"Create QR box"} description="Put multiple finished products and quantities inside a storage box.">
          <WarehouseBoxEditor products={productOptions} box={selectedBox?{id:String(selectedBox.id),name:String(selectedBox.name),location:String(selectedBox.location||""),items:selectedLines}:undefined}/>
        </Panel>
        <Panel title="Open or find a QR box" description="Enter the box ID or choose a generated label.">
          <form method="get" className="form-grid" style={{alignItems:"end"}}>
            <Field label="Box ID" name="box" defaultValue={params.box??""} placeholder="BOX-0000000000"/>
            <button className="button" type="submit">Open box</button>
          </form>
        </Panel>
      </div>
      <Panel title="QR Box Inventory" description={`${qrBoxes.length} storage boxes`}>
        {qrBoxes.length?<div className="qr-label-grid">{qrBoxes.map((box)=><article className="qr-label" key={String(box.id)}>
          <img src={box.qr} alt={`QR code for ${String(box.name)}`} width={160} height={160}/>
          <div><b>{String(box.id)}</b><strong>{String(box.name)}</strong><span>{String(box.location||"No location")}</span><span>{boxItemRows.filter(i=>i.box_id===box.id).length} product lines</span></div>
          <div className="box-label-actions">
            <a className="button small" href={`/erp/finished-goods?box=${encodeURIComponent(String(box.id))}#finished-boxes`}>Edit</a>
            <form action={setWarehouseBoxActive}>
              <Hidden name="box_id" value={String(box.id)} />
              <Hidden name="active" value={box.active?"false":"true"} />
              <button className="button small" type="submit">{box.active?"Deactivate":"Activate"}</button>
            </form>
          </div>
        </article>)}</div>:<div className="empty-state">No QR boxes created yet.</div>}
      </Panel>
    </section>
    <div className="split section-gap"><div>
      <Panel title="Finished product master" description="Set product identity, specification, unit, ownership and minimum stock. No bill-of-material workflow is included."><ProductForm/></Panel>
      <Panel title="Finished inward" description="Use inward for opening balances, purchases, returns and approved stock adjustments.">
        {choices.length?<form action={postFinishedInward} className="form-stack"><Hidden name="idempotency_key" value={token}/><div className="form-grid">
          <ChoiceField label="Product" name="product_id" choices={choices} required/><Field label="Date" name="tx_date" type="date" required defaultValue={today}/>
          <Field label="Quantity" name="quantity" type="number" min="0.000001" step="0.000001" required/><Field label="Ownership" name="ownership" options={["Company","Customer"]}/>
          <Field label="Owner / customer" name="owner_party"/><Field label="Party / supplier" name="party"/><Field label="Reference" name="reference"/>
          <Field label="Source" name="source" options={["Manual inward","Customer return","Opening balance","Adjustment"]}/><Field label="Remarks" name="remarks"/>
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
