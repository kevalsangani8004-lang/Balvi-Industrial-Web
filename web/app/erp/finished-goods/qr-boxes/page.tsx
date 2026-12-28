import Image from "next/image";
import QRCode from "qrcode";
import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { BALVI_COMPANY_ID } from "@/lib/company";
import { DataTable, ErrorNotice, Hidden, PageHeader, Panel } from "@/components/ui";
import { FinishedTabs } from "@/components/finished-tabs";
import { WarehouseBoxEditor } from "@/components/warehouse-box-editor";
import { WarehouseCameraScanner } from "@/components/warehouse-qr";
import { PrintButton } from "@/components/print-export";
import { setWarehouseBoxActive } from "@/app/erp/actions";

export default async function FinishedQrBoxesPage({searchParams}:{searchParams:Promise<{box?:string;error?:string;saved?:string}>}) {
  const params=await searchParams;
  const supabase=await createClient();
  const requestHeaders=await headers();
  const proto=requestHeaders.get("x-forwarded-proto");
  const host=requestHeaders.get("x-forwarded-host")??requestHeaders.get("host");
  const deploymentOrigin=host?`${proto??"https"}://${host}`:"";
  const baseUrl=(process.env.NEXT_PUBLIC_SITE_URL??deploymentOrigin).replace(/\/$/,"");
  const [{data:boxes},{data:items},{data:products}] = await Promise.all([
    supabase.from("warehouse_boxes").select("*").eq("company_id",BALVI_COMPANY_ID).order("name").limit(2000),
    supabase.from("warehouse_box_items").select("*").eq("company_id",BALVI_COMPANY_ID).limit(10000),
    supabase.from("finished_products").select("id,code,name,unit").eq("company_id",BALVI_COMPANY_ID).eq("active",true).order("code").limit(2000),
  ]);
  const boxRows=(boxes??[]);
  const itemRows=(items??[]);
  const productOptions=((products??[]) as {id:number;code:string;name:string;unit:string}[]).map(p=>({...p,unit:p.unit||"PCS"}));
  const selected=boxRows.find(b=>String(b.id)===String(params.box??""));
  const selectedLines=selected?itemRows.filter(i=>i.box_id===selected.id).map(i=>({product_id:String(i.product_id??""),product_name:String(i.product_name),quantity:Number(i.quantity),unit:String(i.unit||"")})):[];
  const labels=await Promise.all(boxRows.map(async box=>{
    const payload=`${baseUrl}/erp/warehouse/scan?box=${encodeURIComponent(String(box.id))}`;
    return {...box,qr:await QRCode.toDataURL(payload,{width:220,margin:1,errorCorrectionLevel:"M"})};
  }));
  return <>
    <PageHeader eyebrow="PRODUCT CONTROL" title="Finished Product Management" description="Create and manage QR storage boxes for finished products." actions={<><WarehouseCameraScanner/><PrintButton label="Print box QR"/></>}/>
    {params.error&&<ErrorNotice error={params.error}/>}
    {params.saved&&<div className="notice info">QR box saved.</div>}
    <FinishedTabs/>
    <div className="dashboard-split">
      <Panel title={selected?"Edit QR box":"Create QR box"} description="Put multiple finished products and quantities inside a box.">
        <WarehouseBoxEditor products={productOptions} box={selected?{id:String(selected.id),name:String(selected.name),location:String(selected.location||""),items:selectedLines}:undefined}/>
      </Panel>
      <Panel title="Open QR box" description="Enter the box ID to edit it.">
        <form method="get" className="form-grid" style={{alignItems:"end"}}>
          <label className="field"><span>Box ID</span><input name="box" defaultValue={params.box??""} placeholder="BOX-0000000000"/></label>
          <button className="button" type="submit">Open box</button>
        </form>
      </Panel>
    </div>
    <Panel title="QR Box Inventory" description={`${labels.length} boxes`}>
      {labels.length?<div className="qr-label-grid">{labels.map(box=><article className="qr-label" key={String(box.id)}>
        <Image unoptimized src={box.qr} alt={`QR code for ${String(box.name)}`} width={160} height={160}/>
        <div><b>{String(box.id)}</b><strong>{String(box.name)}</strong><span>{String(box.location||"No location")}</span><span>{itemRows.filter(i=>i.box_id===box.id).length} product lines</span></div>
        <div className="box-label-actions">
          <a className="button small" href={`/erp/finished-goods/qr-boxes?box=${encodeURIComponent(String(box.id))}`}>Edit</a>
          <form action={setWarehouseBoxActive}><Hidden name="box_id" value={String(box.id)}/><Hidden name="active" value={box.active?"false":"true"}/><button className="button small" type="submit">{box.active?"Deactivate":"Activate"}</button></form>
        </div>
      </article>)}</div>:<div className="empty-state">No QR boxes created.</div>}
    </Panel>
    <Panel title="All QR boxes"><DataTable searchPlaceholder="Search records…" rows={boxRows as Record<string,unknown>[]} columns={[
      {key:"id",label:"Box ID"},
      {key:"name",label:"Box name"},
      {key:"location",label:"Location"},
      {key:"active",label:"Status",render:r=>r.active?<span className="tag good">Active</span>:<span className="tag warn">Inactive</span>},
    ]} empty="No boxes created."/></Panel>
  </>;
}

