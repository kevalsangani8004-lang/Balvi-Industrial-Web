import { createClient } from "@/lib/supabase/server";
import { BALVI_COMPANY_ID } from "@/lib/company";
import { CsvDownload } from "@/components/csv-download";
import { DataTable, formatNumber, PageHeader, Panel } from "@/components/ui";
import { FinishedTabs } from "@/components/finished-tabs";
import { PrintButton } from "@/components/print-export";

export default async function FinishedProductHistoryPage(){
  const supabase=await createClient();
  const [{data:transactions},{data:products}] = await Promise.all([
    supabase.from("finished_stock_transactions").select("*").eq("company_id",BALVI_COMPANY_ID).order("tx_date",{ascending:false}).limit(5000),
    supabase.from("finished_products").select("id,code,name").eq("company_id",BALVI_COMPANY_ID).limit(2000),
  ]);
  const productMap=new Map((products??[]).map(p=>[String(p.id),p]));
  const rows=((transactions??[]) as Record<string,unknown>[]).map(t=>({...t,product_label:`${productMap.get(String(t.product_id))?.code??"?"} · ${productMap.get(String(t.product_id))?.name??"Unknown"}`}));
  return <>
    <PageHeader eyebrow="PRODUCT CONTROL" title="Finished Product Management" description="Complete finished-product transaction history." actions={<><CsvDownload filename="BIC_Finished_Product_History.csv" rows={rows}/><PrintButton/></>}/>
    <FinishedTabs/>
    <Panel title="Product History" description="Production, inward, dispatch and reversal movements.">
      <DataTable searchPlaceholder="Search records…" rows={rows} columns={[
        {key:"tx_date",label:"Date"},
        {key:"tx_no",label:"Reference"},
        {key:"product_label",label:"Product"},
        {key:"tx_type",label:"Activity"},
        {key:"quantity",label:"Quantity",render:r=>formatNumber(r.quantity)},
        {key:"party",label:"Party"},
        {key:"reference",label:"Document"},
      ]} empty="No finished-product history."/>
    </Panel>
  </>;
}

