import { createClient } from "@/lib/supabase/server";
import { BALVI_COMPANY_ID } from "@/lib/company";
import { ChoiceField, DataTable, PageHeader, Panel, formatNumber } from "@/components/ui";
import { CsvDownload } from "@/components/csv-download";
import { PrintButton } from "@/components/print-export";

export default async function StockLedgerPage({searchParams}:{searchParams:Promise<{material?:string}>}) {
  const params=await searchParams;
  const supabase=await createClient();
  const [{data:materials},{data:transactions}]=await Promise.all([
    supabase.from("materials").select("id,code,name,unit,opening_quantity").eq("company_id",BALVI_COMPANY_ID).eq("active",true).order("code").limit(2000),
    supabase.from("material_transactions").select("*").eq("company_id",BALVI_COMPANY_ID).order("transaction_date",{ascending:true}).order("created_at",{ascending:true}).limit(10000),
  ]);
  const materialId=params.material ?? "";
  const selected=(materials??[]).find((m)=>String(m.id)===materialId);
  const list=(transactions??[]).filter((t)=>!materialId||String(t.material_id)===materialId);
  let balance=selected?Number(selected.opening_quantity??0):0;
  const rows: Record<string,unknown>[] = [];
  for (const tx of list) {
    balance+=tx.movement==="Inward"?Number(tx.quantity??0):-Number(tx.quantity??0);
    rows.push({...tx,balance});
  }
  rows.reverse();
  return <>
    <PageHeader eyebrow="INVENTORY CONTROL" title="Stock Ledger" description="Review running balances and trace every material movement." actions={<><CsvDownload filename="BIC_Stock_Ledger.csv" rows={rows}/><PrintButton/></>}/>
    <Panel title="Stock Ledger" description="Select a material to calculate its running balance.">
      <form className="form-stack" method="get">
        <ChoiceField label="Material" name="material" required={false} choices={[
          {value:"",label:"All materials"},
          ...(materials??[]).map((m)=>({value:String(m.id),label:`${m.code} · ${m.name}`})),
        ]} defaultValue={materialId}/>
        <button className="button" type="submit">View Ledger</button>
      </form>
    </Panel>
    <Panel title="Movement ledger">
      <DataTable
        rows={rows}
        columns={[
          {key:"transaction_date",label:"Date"},
          {key:"batch_id",label:"Batch ID",render:r=>r.batch_id?<b>{String(r.batch_id)}</b>:"—"},
          {key:"material_id",label:"Material"},
          {key:"movement",label:"Movement"},
          {key:"quantity",label:"Quantity",render:r=>`${r.movement==="Inward"?"+":"−"}${formatNumber(r.quantity)}`},
          {key:"balance",label:"Running balance",render:r=><b>{formatNumber(r.balance)}</b>},
          {key:"party",label:"Party"},
          {key:"reference",label:"Reference"},
          {key:"location",label:"Location"},
        ]}
        empty="No ledger movements found."
      />
    </Panel>
  </>;
}

