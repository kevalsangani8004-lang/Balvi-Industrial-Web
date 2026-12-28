import { createClient } from "@/lib/supabase/server";
import { BALVI_COMPANY_ID } from "@/lib/company";
import { CsvDownload } from "@/components/csv-download";
import { DataTable, formatNumber, PageHeader, Panel, stockBadge } from "@/components/ui";
import { FinishedTabs } from "@/components/finished-tabs";
import { PrintButton } from "@/components/print-export";

export default async function FinishedStockPage(){
  const supabase=await createClient();
  const [{data:products},{data:transactions}] = await Promise.all([
    supabase.from("finished_products").select("*").eq("company_id",BALVI_COMPANY_ID).eq("active",true).order("code").limit(2000),
    supabase.from("finished_stock_transactions").select("*").eq("company_id",BALVI_COMPANY_ID).limit(5000),
  ]);
  const balances=new Map<string,number>();
  for(const tx of transactions??[]){
    const id=String(tx.product_id);
    balances.set(id,(balances.get(id)??0)+Number(tx.direction??0)*Number(tx.quantity??0));
  }
  const rows=((products??[]) as Record<string,unknown>[]).map(p=>({...p,balance:balances.get(String(p.id))??0}));
  return <>
    <PageHeader eyebrow="PRODUCT CONTROL" title="Finished Product Management" description="Finished stock and availability." actions={<><CsvDownload filename="BIC_Finished_Stock.csv" rows={rows}/><PrintButton/></>}/>
    <FinishedTabs/>
    <Panel title="Finished Stock" description="Calculated from production, inward and dispatch transactions.">
      <DataTable searchPlaceholder="Search records…" rows={rows} columns={[
        {key:"code",label:"Code"},
        {key:"name",label:"Product"},
        {key:"unit",label:"Unit"},
        {key:"balance",label:"Available",render:r=><b>{formatNumber(r.balance)} {String(r.unit??"")}</b>},
        {key:"min_stock",label:"Minimum",render:r=>formatNumber(r.min_stock)},
        {key:"status",label:"Status",render:r=>stockBadge(Number(r.balance),Number(r.min_stock))},
      ]} empty="No finished products found."/>
    </Panel>
  </>;
}

