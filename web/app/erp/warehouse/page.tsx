import QRCode from "qrcode";
import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { BALVI_COMPANY_ID } from "@/lib/company";
import { DataTable, PageHeader, Panel } from "@/components/ui";
import { WarehouseCameraScanner } from "@/components/warehouse-qr";
import { PrintButton } from "@/components/print-export";

export default async function WarehousePage({searchParams}:{searchParams:Promise<{query?:string}>}) {
  const params=await searchParams;
  const query=(params.query??"").trim().toLowerCase();
  const supabase=await createClient();
  const requestHeaders=await headers();
  const forwardedProto=requestHeaders.get("x-forwarded-proto");
  const forwardedHost=requestHeaders.get("x-forwarded-host")??requestHeaders.get("host");
  const deploymentOrigin=forwardedHost?`${forwardedProto??"https"}://${forwardedHost}`:"";
  const [{data:materials},{data:products}] = await Promise.all([
    supabase.from("materials").select("id,code,name,unit,location,opening_quantity,active").eq("company_id",BALVI_COMPANY_ID).order("code").limit(2000),
    supabase.from("finished_products").select("id,code,name,unit,location,active").eq("company_id",BALVI_COMPANY_ID).order("code").limit(2000),
  ]);
  const baseUrl=process.env.NEXT_PUBLIC_SITE_URL??deploymentOrigin;

  const materialRows=(materials??[])
    .filter((row)=>!query||[row.code,row.name,row.location].join(" ").toLowerCase().includes(query))
    .map((row)=>({...row,type:"Raw material"}));
  const productRows=(products??[])
    .filter((row)=>!query||[row.code,row.name,row.location].join(" ").toLowerCase().includes(query))
    .map((row)=>({...row,type:"Finished product"}));
  const allRows=[...materialRows,...productRows];

  const labels=await Promise.all(allRows.map(async (row)=>{
    const kind=row.type==="Raw material"?"material":"finished";
    const payload=baseUrl
      ? `${baseUrl.replace(/\/$/,"")}/erp/warehouse/scan?type=${kind}&id=${encodeURIComponent(String(row.id))}`
      : `/erp/warehouse/scan?type=${kind}&id=${encodeURIComponent(String(row.id))}`;
    return {
      ...row,
      payload,
      qr:await QRCode.toDataURL(payload,{width:220,margin:1,errorCorrectionLevel:"M"}),
    };
  }));

  return <>
    <PageHeader eyebrow="WAREHOUSE CONTROL" title="Warehouse" description="Generate QR labels, print warehouse tags, and open any inventory item from a phone." actions={<><WarehouseCameraScanner/><PrintButton label="Print QR labels"/></>}/>
    <Panel title="Find warehouse items" description="QR labels open the item page after phone sign-in.">
      <form method="get" className="form-grid" style={{alignItems:"end"}}>
        <label className="field"><span>Search code, name or location</span><input name="query" defaultValue={params.query??""}/></label>
        <button className="button primary" type="submit">Search</button>
      </form>
    </Panel>
    <Panel title="Warehouse QR labels" description={`${labels.length} active and inactive item labels`}>
      {labels.length?<div className="qr-label-grid">{labels.map((row)=><article className="qr-label" key={`${row.type}-${row.id}`}>
        <img src={row.qr} alt={`QR code for ${String(row.code)} ${String(row.name)}`} width={160} height={160}/>
        <div><b>{String(row.code)}</b><strong>{String(row.name)}</strong><span>{row.type} · {String(row.location||"No location")}</span></div>
      </article>)}</div>:<div className="empty-state">No warehouse items match this search.</div>}
    </Panel>
    <Panel title="Item register" description="This list mirrors the generated labels.">
      <DataTable rows={allRows as Record<string,unknown>[]} columns={[
        {key:"type",label:"Type"},
        {key:"code",label:"Code"},
        {key:"name",label:"Name"},
        {key:"unit",label:"Unit"},
        {key:"location",label:"Location"},
        {key:"active",label:"Status",render:r=>r.active?<span className="tag good">Active</span>:<span className="tag warn">Inactive</span>},
      ]} empty="No warehouse items found."/>
    </Panel>
  </>;
}
