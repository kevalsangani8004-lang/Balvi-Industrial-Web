import QRCode from "qrcode";
import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { BALVI_COMPANY_ID } from "@/lib/company";
import { DataTable, ErrorNotice, PageHeader, Panel } from "@/components/ui";
import { WarehouseCameraScanner } from "@/components/warehouse-qr";
import { WarehouseBoxEditor } from "@/components/warehouse-box-editor";
import { PrintButton } from "@/components/print-export";
import { setWarehouseBoxActive } from "@/app/erp/actions";
import { Hidden } from "@/components/ui";

export default async function WarehousePage({searchParams}:{searchParams:Promise<{query?:string;box?:string;error?:string;saved?:string}>}) {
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
  const productRows=((products??[]) as {id:number;code:string;name:string;unit:string}[]).map(p=>({...p,unit:p.unit||"PCS"}));
  const query=(params.query??"").trim().toLowerCase();
  const filtered=boxRows.filter((box)=>!query||[box.id,box.name,box.location].join(" ").toLowerCase().includes(query));
  const labels=await Promise.all(filtered.map(async (box)=>{
    const payload=`${baseUrl}/erp/warehouse/scan?box=${encodeURIComponent(String(box.id))}`;
    return {...box,payload,qr:await QRCode.toDataURL(payload,{width:220,margin:1,errorCorrectionLevel:"M"})};
  }));
  const selected=boxRows.find((box)=>String(box.id)===String(params.box));
  const selectedLines=selected?(itemRows.filter((item)=>item.box_id===selected.id).map((item)=>({
    product_id:String(item.product_id??""),
    product_name:String(item.product_name),
    quantity:Number(item.quantity),
    unit:String(item.unit||""),
  }))):[];

  return <>
    <PageHeader eyebrow="WAREHOUSE CONTROL" title="Warehouse" description="Create QR boxes, place multiple finished products inside, and edit quantities or names." actions={<><WarehouseCameraScanner/><PrintButton label="Print box QR"/></>}/>
    {params.error&&<ErrorNotice error={params.error}/>}
    {params.saved&&<div className="notice info">Warehouse box saved.</div>}
    <div className="stats-grid warehouse-metrics">
      <div className="stat-card"><span className="stat-detail">QR Boxes</span><strong>{boxRows.length}</strong><span>Storage containers</span></div>
      <div className="stat-card"><span className="stat-detail">Saved Locations</span><strong>{boxRows.filter(b=>b.location).length}</strong><span>Boxes with a location</span></div>
      <div className="stat-card"><span className="stat-detail">Box Lines</span><strong>{itemRows.length}</strong><span>Product entries</span></div>
    </div>
    <section className="dashboard-split">
      <article className="panel">
        <div className="panel-head"><div><h2>{selected?"Edit QR box":"Create QR box"}</h2><p className="muted">A box can contain multiple finished products.</p></div></div>
        <WarehouseBoxEditor products={productRows} box={selected?{id:String(selected.id),name:String(selected.name),location:String(selected.location||""),items:selectedLines}:undefined}/>
      </article>
      <article className="panel">
        <div className="panel-head"><div><h2>Open a QR box</h2></div></div>
        <form method="get" className="form-grid" style={{alignItems:"end"}}>
          <label className="field"><span>Enter Box ID</span><input name="box" defaultValue={params.box??""} placeholder="BOX-0000000000"/></label>
          <button className="button" type="submit">Open box</button>
        </form>
        <div className="divider"/>
        <form method="get" className="form-grid" style={{alignItems:"end"}}>
          <label className="field"><span>Search box, code or location</span><input name="query" defaultValue={params.query??""}/></label>
          <button className="button primary" type="submit">Search</button>
        </form>
      </article>
    </section>
    <Panel title="QR Box Inventory" description={`${filtered.length} boxes`}>
      {labels.length?<div className="qr-label-grid">{labels.map((box)=><article className="qr-label" key={String(box.id)}>
        <img src={box.qr} alt={`QR code for ${String(box.name)}`} width={160} height={160}/>
        <div><b>{String(box.id)}</b><strong>{String(box.name)}</strong><span>{String(box.location||"No location")}</span><span>{itemRows.filter(i=>i.box_id===box.id).length} product lines</span></div>
        <form action={setWarehouseBoxActive} className="button-row">
          <Hidden name="box_id" value={String(box.id)} />
          <Hidden name="active" value={box.active?"false":"true"} />
          <button className="button small" type="submit">{box.active?"Deactivate":"Activate"}</button>
        </form>
      </article>)}</div>:<div className="empty-state">No QR boxes found. Create the first box.</div>}
    </Panel>
    <Panel title="All QR boxes" description="Open a box to edit its name or product quantities.">
      <DataTable rows={filtered as Record<string,unknown>[]} columns={[
        {key:"id",label:"Box ID"},
        {key:"name",label:"Box name"},
        {key:"location",label:"Location"},
        {key:"active",label:"Status",render:r=>r.active?<span className="tag good">Active</span>:<span className="tag warn">Inactive</span>},
      ]} empty="No boxes created."/>
    </Panel>
  </>;
}
