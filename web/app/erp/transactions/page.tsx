import { createClient } from "@/lib/supabase/server";
import { BALVI_COMPANY_ID } from "@/lib/company";
import { ChoiceField, DataTable, ErrorNotice, Field, Hidden, PageHeader, Panel, formatNumber } from "@/components/ui";
import { postMaterialMovement } from "@/app/erp/actions";
import { randomUUID } from "node:crypto";
import { CsvDownload } from "@/components/csv-download";
import { PrintButton } from "@/components/print-export";

export default async function StockTransactionsPage({searchParams}:{searchParams:Promise<{error?:string;saved?:string}>}) {
  const params=await searchParams;
  const supabase=await createClient();
  const [{data:materials},{data:transactions}]=await Promise.all([
    supabase.from("materials").select("id,code,name,unit").eq("company_id",BALVI_COMPANY_ID).eq("active",true).order("code").limit(2000),
    supabase.from("material_transactions").select("*").eq("company_id",BALVI_COMPANY_ID).order("transaction_date",{ascending:false}).order("created_at",{ascending:false}).limit(500),
  ]);
  const choices=(materials??[]).map((m)=>({value:String(m.id),label:`${m.code} · ${m.name} (${m.unit})`}));
  const rows=(transactions??[]) as Record<string,unknown>[];
  return <>
    <PageHeader eyebrow="INVENTORY CONTROL" title="Stock Transactions" description="Record inward receipts and outward issues with traceable references." actions={<><CsvDownload filename="BIC_Stock_Transactions.csv" rows={rows}/><PrintButton/></>}/>
    {params.error&&<ErrorNotice error={params.error}/>}
    {params.saved&&<div className="notice info">Stock movement saved and shared with the company.</div>}
    <Panel title="New Stock Movement" description="Use the same unit as the material master.">
      {choices.length?<form action={postMaterialMovement} className="form-stack">
        <Hidden name="idempotency_key" value={randomUUID()} />
        <div className="form-grid">
          <ChoiceField label="Movement Type" name="movement" choices={[{value:"Inward",label:"Inward / Receipt"},{value:"Outward",label:"Outward / Issue"}]} required/>
          <Field label="Date" name="transaction_date" type="date" required defaultValue={new Date().toISOString().slice(0,10)} />
          <Field label="Batch ID" name="batch_id" readOnly defaultValue="Auto-generated on Inward (BIC-YYMMDD-001)" />
          <ChoiceField label="Material" name="material_id" choices={choices} required/>
          <Field label="Quantity" name="quantity" type="number" min="0.000001" step="0.000001" required/>
          <Field label="Party / Supplier / Customer" name="party"/>
          <Field label="Reference / Challan / PO No." name="reference"/>
          <Field label="Store / Location" name="location"/>
          <Field label="Remarks" name="remarks"/>
        </div>
        <button className="button primary" type="submit">Save Transaction</button>
      </form>:<div className="empty-state">Add a material before recording stock movements.</div>}
    </Panel>
    <Panel title="Transaction History" description="Latest entries first.">
      <DataTable
        rows={rows}
        columns={[
          {key:"transaction_date",label:"Date"},
          {key:"batch_id",label:"Batch ID",render:r=>r.batch_id?<b>{String(r.batch_id)}</b>:"—"},
          {key:"movement",label:"Movement",render:r=><span className={`tag ${r.movement==="Outward"?"bad":"good"}`}>{String(r.movement)}</span>},
          {key:"material_id",label:"Material"},
          {key:"quantity",label:"Quantity",render:r=>formatNumber(r.quantity)},
          {key:"party",label:"Party"},
          {key:"reference",label:"Reference"},
          {key:"location",label:"Location"},
          {key:"remarks",label:"Remarks"},
        ]}
        empty="No stock movements found."
      />
    </Panel>
  </>;
}

