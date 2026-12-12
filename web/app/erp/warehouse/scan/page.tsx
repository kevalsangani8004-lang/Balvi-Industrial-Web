import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { BALVI_COMPANY_ID } from "@/lib/company";
import { Notice, PageHeader, Panel } from "@/components/ui";

export default async function WarehouseScanPage({searchParams}:{searchParams:Promise<{type?:string;id?:string}>}) {
  const params=await searchParams;
  const supabase=await createClient();
  const kind=params.type==="finished"?"Finished product":"Raw material";
  let item:null|Record<string,unknown> = null;
  if(params.type==="finished" && params.id) {
    const {data}=await supabase.from("finished_products").select("*").eq("company_id",BALVI_COMPANY_ID).eq("id",Number(params.id)).maybeSingle();
    item=data;
  } else if(params.type==="material" && params.id) {
    const {data}=await supabase.from("materials").select("*").eq("company_id",BALVI_COMPANY_ID).eq("id",params.id).maybeSingle();
    item=data;
  }
  return <>
    <PageHeader eyebrow="WAREHOUSE QR" title="Scanned inventory item" description="Verified item details for warehouse operations."/>
    {!item?<Notice kind="error">This QR code does not match an active BALVI warehouse item.</Notice>:<Panel title={kind}>
      <div className="scan-item">
        <div><span>Code</span><strong>{String(item.code)}</strong></div>
        <div><span>Name</span><strong>{String(item.name)}</strong></div>
        <div><span>Location</span><strong>{String(item.location||"Not assigned")}</strong></div>
        <div><span>Unit</span><strong>{String(item.unit||"—")}</strong></div>
        {params.type==="material"&&<div><span>Opening stock</span><strong>{String(item.opening_quantity??0)}</strong></div>}
      </div>
      <div className="button-row section-gap">
        {params.type==="material"?<Link className="button primary" href="/erp/transactions">Record stock movement</Link>:<Link className="button primary" href="/erp/finished-goods">Open finished goods</Link>}
        <Link className="button" href="/erp/warehouse">Back to warehouse</Link>
      </div>
    </Panel>}
  </>;
}
