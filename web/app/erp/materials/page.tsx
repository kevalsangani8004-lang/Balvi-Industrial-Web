import Link from "next/link";
import { FormDialog, WorkspaceTabs } from "@/components/workspace";
import { createClient } from "@/lib/supabase/server";
import { BALVI_COMPANY_ID } from "@/lib/company";
import { ChoiceField, DataTable, ErrorNotice, Field, Hidden, Metric, Notice, PageHeader, Panel, formatNumber, stockBadge } from "@/components/ui";
import { ExportButtons } from "@/components/report-exporter";
import { postMaterialMovement, reverseMaterialTransaction, saveMaterial, setMasterActive } from "@/app/erp/actions";

type Material = Record<string,string|number|boolean|null|undefined>;
const today = new Date().toISOString().slice(0,10);

function MaterialForm({ item }: { item?: Material }) {
  return <form action={saveMaterial} className="form-stack">
    {item?.id && <Hidden name="id" value={String(item.id)} />}
    <div className="form-grid">
      {item
        ? <Field label="Batch ID" name="code" required readOnly defaultValue={item.code} />
        : <Field label="Batch ID" name="code" readOnly defaultValue="Assigned on save (BIC-YYMMDD-001)" />}
      <Field label="Date of Receipt" name="date_of_receipt" type="date" defaultValue={item?.date_of_receipt ?? today} />
      <Field label="Party Name" name="party_name" defaultValue={item?.party_name} />
      <Field label="Party Bill No." name="party_bill_no" defaultValue={item?.party_bill_no} />
      <Field label="Party Bill Date" name="party_bill_date" type="date" defaultValue={item?.party_bill_date} />
      <Field label="Vehicle No." name="vehicle_no" defaultValue={item?.vehicle_no} />
      <Field label="Item Name / Description" name="name" required defaultValue={item?.name} />
      <Field label="Quantity — Weight" name="weight_qty" type="number" step="0.000001" min="0" defaultValue={item?.weight_qty ?? 0} />
      <Field label="Weight Unit" name="weight_unit" options={["kg","MT"]} defaultValue={item?.weight_unit ?? "kg"} />
      <Field label="Quantity — Pcs" name="pcs_qty" type="number" step="0.000001" min="0" defaultValue={item?.pcs_qty ?? 0} />
      <Field label="UOM" name="unit" required defaultValue={item?.unit ?? "kg"} placeholder="kg, MT, pcs, m…" />
      <Field label="Batch No. of Party" name="party_batch_no" defaultValue={item?.party_batch_no} />
      <Field label="Heat No." name="heat_no" defaultValue={item?.heat_no} />
      <Field label="Our PO No." name="po_no" defaultValue={item?.po_no} />
      <Field label="PO Date" name="po_date" type="date" defaultValue={item?.po_date} />
      <Field label="Item to be Produced" name="item_to_be_produced" defaultValue={item?.item_to_be_produced} />
      <Field label="Expected Quantity to be Produced" name="expected_qty_to_produce" type="number" step="0.000001" min="0" defaultValue={item?.expected_qty_to_produce ?? 0} />
      <Field label="Where Production Will Be Done" name="production_location" defaultValue={item?.production_location} />
      <Field label="Remark" name="notes" defaultValue={item?.notes} />
      <Field label="Minimum stock" name="minimum_quantity" type="number" step="0.000001" min="0" defaultValue={item?.minimum_quantity ?? 0} />
      <Field label="Ownership" name="ownership" options={["Company","Customer"]} defaultValue={item?.ownership ?? "Company"} />
      <Field label="Owner / customer" name="owner_party" defaultValue={item?.owner_party} />
      <Field label="Storage location" name="location" defaultValue={item?.location} />
      <Field label="Type / category" name="material_type" defaultValue={item?.material_type} />
      <Field label="Grade" name="grade" defaultValue={item?.grade} />
    </div>
    <div className="form-actions"><button className="button" type="reset">Clear Form</button><button className="button primary" type="submit">{item ? "Save material changes" : "Add material"}</button></div>
  </form>;
}

export default async function MaterialsPage({ searchParams }: { searchParams: Promise<{ error?: string; saved?: string }> }) {
  const params = await searchParams;
  const supabase = await createClient();
  const [{ data: materials, error: materialError }, { data: transactions, error: txError }, { data: canDeactivate }] = await Promise.all([
    supabase.from("materials").select("*").eq("company_id", BALVI_COMPANY_ID).order("code").limit(2000),
    supabase.from("material_transactions").select("*").eq("company_id", BALVI_COMPANY_ID).order("transaction_date",{ascending:false}).limit(2000),
    supabase.rpc("balvi_has_permission" as never,{p_company_id:BALVI_COMPANY_ID,p_permission_key:"materials.delete"} as never),
  ]);
  const {data:canReverse}=await supabase.rpc("balvi_has_permission" as never,{p_company_id:BALVI_COMPANY_ID,p_permission_key:"transactions.delete"} as never);
  const list = (materials ?? []) as Material[];
  const txs = (transactions ?? []) as Material[];
  const balances = new Map<string,number>();
  for (const m of list) balances.set(String(m.id),Number(m.opening_quantity ?? 0));
  for (const t of txs) balances.set(String(t.material_id),(balances.get(String(t.material_id)) ?? 0) + (t.movement === "Inward" ? 1 : -1) * Number(t.quantity ?? 0));
  const rows:Material[] = list.map((m):Material => ({ ...m, balance: balances.get(String(m.id)) ?? 0 }));
  const choices = list.filter(m=>m.active===true).map((m) => ({ value:String(m.id), label:`${m.code} · ${m.name} (${formatNumber(balances.get(String(m.id)))} ${m.unit})` }));
  const token = crypto.randomUUID();
  return <>
    <PageHeader title="Material Management" description="Materials, stock movements, ledger and reports" actions={<ExportButtons filename={`BIC_Materials_Master_${today}.csv`} title="Materials Master Report" subtitle={`Total materials: ${rows.length}`} rows={rows as unknown as Record<string, unknown>[]} />} />
    {params.error && <ErrorNotice error={params.error} />}
    {params.saved && <Notice>Saved successfully.</Notice>}
    {(materialError || txError) && <Notice kind="warn">Some data could not be loaded: {(materialError ?? txError)?.message}. Check your connection and access permissions.</Notice>}
    <WorkspaceTabs tabs={[
      {id:"master",label:"Materials Master",content:<>
        <div className="subsection-heading"><div><h2>Materials Master</h2><p className="muted">Define material type, grade, size, ownership and reorder level</p></div>
          <FormDialog id="new-material" title="Add Material" trigger="＋ Add Material"><Panel title="Material master" description="Register an item with its dimensions, grade, unit, ownership, and opening balance."><MaterialForm /></Panel></FormDialog>
        </div>
        <Panel title="Current stock" description="Balances include opening stock and the loaded movement history.">
          <DataTable searchPlaceholder="Search batch ID, party, bill no., item, heat no., PO…" filters={[{key:"material_type",label:"All material types"},{key:"ownership",label:"All ownership"}]} rows={rows} columns={[
            {key:"code",label:"Batch ID"},{key:"date_of_receipt",label:"Receipt Date"},{key:"party_name",label:"Party Name"},{key:"party_bill_no",label:"Bill No."},{key:"vehicle_no",label:"Vehicle No."},{key:"name",label:"Item Name"},
            {key:"weight_qty",label:"Weight",render:(r)=>`${formatNumber(r.weight_qty)} ${String(r.weight_unit || "kg")}`},{key:"pcs_qty",label:"Pcs",render:(r)=>formatNumber(r.pcs_qty)},{key:"unit",label:"UOM"},
            {key:"party_batch_no",label:"Party Batch"},{key:"heat_no",label:"Heat No."},{key:"po_no",label:"PO No."},{key:"item_to_be_produced",label:"Item to Produce"},{key:"expected_qty_to_produce",label:"Expected Qty",render:(r)=>formatNumber(r.expected_qty_to_produce)},{key:"production_location",label:"Production At"},
            {key:"balance",label:"Available",render:(r)=><b>{formatNumber(r.balance)} {String(r.unit ?? "")}</b>},
            {key:"status",label:"Status",render:(r)=>stockBadge(Number(r.balance),Number(r.minimum_quantity))},
            {key:"active",label:"Master",render:r=>r.active?<span className="tag good">Active</span>:<span className="tag warn">Inactive</span>},
          ]} empty="No materials found. Add the first material using the form." />
        </Panel>
        <Panel title="Edit material details" description="Expand an item to revise its master data.">
          <div className="notice-list">{rows.map((item)=><details key={String(item.id)} className="panel" style={{margin:0,padding:"12px 14px",boxShadow:"none"}}><summary style={{cursor:"pointer",fontWeight:700,fontSize:12}}>{item.code} · {item.name}{item.active===true?"":" · Inactive"}</summary><div className="divider" /><MaterialForm item={item} />{(item.active===true?canDeactivate:canDeactivate)&&<form action={setMasterActive} className="button-row section-gap"><Hidden name="entity" value="materials"/><Hidden name="text_id" value={String(item.id)}/><Hidden name="active" value={item.active===true?"false":"true"}/><button className="button small" type="submit">{item.active===true?"Deactivate material":"Reactivate material"}</button></form>}</details>)}</div>
        </Panel>
      </>},
      {id:"transactions",label:"Stock Transactions",content:<>
        <div className="subsection-heading"><div><h2>Stock Transactions</h2><p className="muted">Record inward receipts and outward issues with traceable references</p></div></div>
        <Panel title="Post stock movement" description="Outward entries are blocked when available stock is insufficient.">
          {choices.length ? <form action={postMaterialMovement} className="form-stack"><Hidden name="idempotency_key" value={token} /><div className="form-grid">
            <ChoiceField label="Material" name="material_id" choices={choices} required />
            <ChoiceField label="Movement" name="movement" choices={[{value:"Inward",label:"Inward / receive"},{value:"Outward",label:"Outward / issue"}]} required />
            <Field label="Date" name="transaction_date" type="date" required defaultValue={today} />
            <Field label="Batch ID" name="batch_id" readOnly defaultValue="Auto-generated on Inward (BIC-YYMMDD-001)" />
            <Field label="Quantity" name="quantity" type="number" step="0.000001" min="0.000001" required />
            <Field label="Party / customer" name="party" />
            <Field label="Reference / document" name="reference" />
            <Field label="Location" name="location" />
            <Field label="Remarks" name="remarks" />
          </div><button className="button primary" type="submit">Post movement</button></form> : <Notice kind="warn">Add a material before posting its first movement.</Notice>}
        </Panel>
      </>},
      {id:"ledger",label:"Stock Ledger",content:<>
        <div className="kpi-row"><Metric label="Active materials" value={rows.filter(m=>m.active===true).length} /><Metric label="Low stock" value={rows.filter(m=>m.active===true&&Number(m.balance)<=Number(m.minimum_quantity)).length} tone="warn" /><Metric label="Stock movements loaded" value={txs.length} /></div>
        <Panel title="Current stock" description="Balances include opening stock and the loaded movement history.">
          <DataTable searchPlaceholder="Search batch ID, party, bill no., item, heat no., PO…" filters={[{key:"material_type",label:"All material types"},{key:"ownership",label:"All ownership"}]} rows={rows} columns={[
            {key:"code",label:"Batch ID"},{key:"date_of_receipt",label:"Receipt Date"},{key:"party_name",label:"Party Name"},{key:"party_bill_no",label:"Bill No."},{key:"vehicle_no",label:"Vehicle No."},{key:"name",label:"Item Name"},
            {key:"weight_qty",label:"Weight",render:(r)=>`${formatNumber(r.weight_qty)} ${String(r.weight_unit || "kg")}`},{key:"pcs_qty",label:"Pcs",render:(r)=>formatNumber(r.pcs_qty)},{key:"unit",label:"UOM"},
            {key:"party_batch_no",label:"Party Batch"},{key:"heat_no",label:"Heat No."},{key:"po_no",label:"PO No."},{key:"item_to_be_produced",label:"Item to Produce"},{key:"expected_qty_to_produce",label:"Expected Qty",render:(r)=>formatNumber(r.expected_qty_to_produce)},{key:"production_location",label:"Production At"},
            {key:"balance",label:"Available",render:(r)=><b>{formatNumber(r.balance)} {String(r.unit ?? "")}</b>},
            {key:"status",label:"Status",render:(r)=>stockBadge(Number(r.balance),Number(r.minimum_quantity))},
            {key:"active",label:"Master",render:r=>r.active?<span className="tag good">Active</span>:<span className="tag warn">Inactive</span>},
          ]} empty="No materials found. Add the first material using the form." />
        </Panel>
        <Panel title="Recent stock ledger" description="Latest 100 movements. Reversals create a linked movement and keep the original for audit." actions={<ExportButtons filename={`BIC_Material_Ledger_${today}.csv`} title="Raw Material Stock Ledger" subtitle={`Movements loaded: ${txs.length}`} rows={txs as unknown as Record<string, unknown>[]} />}><DataTable searchPlaceholder="Search batch ID, movement, party, reference…" filters={[{key:"movement",label:"All movements"}]} rows={txs.slice(0,100)} columns={[
          {key:"transaction_date",label:"Date"},{key:"batch_id",label:"Batch ID",render:(r)=>r.batch_id?<b>{String(r.batch_id)}</b>:"—"},{key:"material_id",label:"Material ID"},{key:"movement",label:"Movement"},
          {key:"quantity",label:"Quantity",render:(r)=>formatNumber(r.quantity)},{key:"party",label:"Party"},{key:"reference",label:"Reference"},
          ...(canReverse?[{key:"reverse",label:"Correction",render:(r:Record<string,unknown>)=>r.reverses_transaction_id?<span className="tag">Reversal</span>:<form action={reverseMaterialTransaction} className="button-row"><Hidden name="transaction_id" value={String(r.id)}/><Hidden name="idempotency_key" value={crypto.randomUUID()}/><input name="reason" aria-label="Reason for reversal" placeholder="Reason" required style={{width:100,padding:6,fontSize:10}}/><button className="button small" type="submit">Reverse</button></form>}] as const:[]),
        ]} empty="No movements posted yet." /></Panel>
      </>},
      {id:"reports",label:"Reports & Export",content:<Panel title="Material Reports" description="Review stock movements for a selected date range and download CSV reports."><Link className="button primary" href="/erp/reports">Open Reports & Export</Link></Panel>},
    ]} />
  </>;
}
