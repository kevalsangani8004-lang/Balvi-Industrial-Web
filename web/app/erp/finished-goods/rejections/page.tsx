import { createClient } from "@/lib/supabase/server";
import { BALVI_COMPANY_ID } from "@/lib/company";
import { CsvDownload } from "@/components/csv-download";
import { DataTable, formatNumber, PageHeader, Panel } from "@/components/ui";
import { FinishedTabs } from "@/components/finished-tabs";
import { PrintButton } from "@/components/print-export";

export default async function FinishedRejectionsPage(){
  const supabase=await createClient();
  const [{data:entries},{data:products}] = await Promise.all([
    supabase.from("production_entries").select("*").eq("company_id",BALVI_COMPANY_ID).gt("rejected_quantity",0).order("production_date",{ascending:false}).limit(3000),
    supabase.from("finished_products").select("id,code,name").eq("company_id",BALVI_COMPANY_ID).limit(2000),
  ]);
  const productMap=new Map((products??[]).map(p=>[String(p.id),p]));
  const rows=((entries??[]) as Record<string,unknown>[]).map(e=>({...e,product_label:`${productMap.get(String(e.product_id))?.code??"?"} · ${productMap.get(String(e.product_id))?.name??"Unknown"}`}));
  return <>
    <PageHeader eyebrow="PRODUCT CONTROL" title="Finished Product Management" description="Rejected and rejected-production records." actions={<><CsvDownload filename="BIC_Rejects_Report.csv" rows={rows}/><PrintButton/></>}/>
    <FinishedTabs/>
    <Panel title="Reject / Rejections" description="Production records containing rejected quantity.">
      <DataTable searchPlaceholder="Search records…" rows={rows} columns={[
        {key:"production_date",label:"Date"},
        {key:"entry_no",label:"Entry"},
        {key:"product_label",label:"Product"},
        {key:"quantity_produced",label:"Produced",render:r=>formatNumber(r.quantity_produced)},
        {key:"accepted_quantity",label:"Accepted",render:r=>formatNumber(r.accepted_quantity)},
        {key:"rejected_quantity",label:"Rejected",render:r=>formatNumber(r.rejected_quantity)},
        {key:"remarks",label:"Remarks"},
      ]} empty="No rejected production records."/>
    </Panel>
  </>;
}

