import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { BALVI_COMPANY_ID } from "@/lib/company";
import { Notice, PageHeader, Panel, DataTable, formatNumber } from "@/components/ui";

export default async function WarehouseBoxScanPage({searchParams}:{searchParams:Promise<{box?:string}>}) {
  const params=await searchParams;
  const supabase=await createClient();
  const boxId=(params.box??"").trim();
  if(!boxId) return <><PageHeader eyebrow="WAREHOUSE QR" title="Invalid QR box" description="No box ID was supplied."/><Notice kind="error">Scan a valid BALVI QR box label.</Notice></>;
  const [{data:box},{data:items}] = await Promise.all([
    supabase.from("warehouse_boxes").select("*").eq("company_id",BALVI_COMPANY_ID).eq("id",boxId).maybeSingle(),
    supabase.from("warehouse_box_items").select("*").eq("company_id",BALVI_COMPANY_ID).eq("box_id",boxId).limit(2000),
  ]);
  if(!box) return <><PageHeader eyebrow="WAREHOUSE QR" title="QR box not found" description={boxId}/><Notice kind="error">This box does not exist in BALVI ERP.</Notice></>;
  const rows=(items??[]).map((item)=>({...item,quantity_display:formatNumber(item.quantity)}));
  return <>
    <PageHeader eyebrow="WAREHOUSE QR" title={String(box.name)} description={`${boxId} · ${String(box.location||"No location")}`}/>
    {!box.active&&<Notice kind="warn">This QR box is inactive.</Notice>}
    <Panel title="Products in this box" description={`${rows.length} product lines`}>
      <DataTable rows={rows as Record<string,unknown>[]} columns={[
        {key:"product_name",label:"Product name"},
        {key:"quantity",label:"Quantity",render:r=>formatNumber(r.quantity)},
        {key:"unit",label:"Unit"},
      ]} empty="No products are stored in this box."/>
      <div className="button-row section-gap">
        <Link className="button primary" href={`/erp/finished-goods?box=${encodeURIComponent(boxId)}#finished-boxes`}>Edit box name / products</Link>
        <Link className="button" href="/erp/finished-goods#finished-boxes">Back to finished products</Link>
      </div>
    </Panel>
  </>;
}
