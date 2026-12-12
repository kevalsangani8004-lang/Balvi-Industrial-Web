import { createClient } from "@/lib/supabase/server";
import { BALVI_COMPANY_ID } from "@/lib/company";
import { DataTable, ErrorNotice, Field, Hidden, Metric, Notice, PageHeader, Panel } from "@/components/ui";
import { saveParty, setMasterActive } from "@/app/erp/actions";
import { CsvDownload } from "@/components/csv-download";
import { PrintButton } from "@/components/print-export";

type Row=Record<string,string|number|boolean|null|undefined>;
function PartyForm({item}:{item?:Row}){
  return <form action={saveParty} className="form-stack">{item?.id&&<Hidden name="id" value={String(item.id)}/>}<div className="form-grid">
    <Field label="Party / organization name" name="name" required defaultValue={item?.name}/>
    <Field label="Relationship" name="kind" options={["Customer","Supplier","Both"]} defaultValue={item?.kind??"Customer"}/>
    <Field label="Phone" name="phone" defaultValue={item?.phone}/><Field label="Email" name="email" type="email" defaultValue={item?.email}/>
    <Field label="Address" name="address" defaultValue={item?.address}/>
  </div><button className="button primary" type="submit">{item?"Save party changes":"Add party"}</button></form>;
}
export default async function PartiesPage({searchParams}:{searchParams:Promise<{error?:string;saved?:string}>}){
  const params=await searchParams;const supabase=await createClient();
  const [{data:parties,error},{data:canRead},{data:canCreate},{data:canUpdate},{data:canDeactivate}]=await Promise.all([
    supabase.from("parties").select("*").eq("company_id",BALVI_COMPANY_ID).order("name").limit(2000),
    supabase.rpc("balvi_has_permission" as never,{p_company_id:BALVI_COMPANY_ID,p_permission_key:"parties.read"} as never),
    supabase.rpc("balvi_has_permission" as never,{p_company_id:BALVI_COMPANY_ID,p_permission_key:"parties.create"} as never),
    supabase.rpc("balvi_has_permission" as never,{p_company_id:BALVI_COMPANY_ID,p_permission_key:"parties.update"} as never),
    supabase.rpc("balvi_has_permission" as never,{p_company_id:BALVI_COMPANY_ID,p_permission_key:"parties.delete"} as never),
  ]);
  const rows=(parties??[]) as Row[];
  return <><PageHeader eyebrow="CUSTOMER & SUPPLIER MASTER" title="Customers & Suppliers" description="Maintain company parties used for material receipts, production orders, and dispatch records." actions={<><CsvDownload filename="BIC_Customers_Suppliers.csv" rows={rows as unknown as Record<string,unknown>[]}/><PrintButton/></>}/>
    {params.error&&<ErrorNotice error={params.error}/ >}{params.saved&&<div className="notice info">Party master data saved.</div>}
    {error&&<Notice kind="warn">Party data could not be loaded: {error.message}. Apply the party master migration and check your role permissions.</Notice>}
    {!canRead&&<Notice kind="warn">Your role cannot read the customer and supplier master.</Notice>}
    <div className="kpi-row section-gap"><Metric label="Party records" value={rows.length}/><Metric label="Customers" value={rows.filter(p=>p.kind==="Customer"||p.kind==="Both").length}/><Metric label="Suppliers" value={rows.filter(p=>p.kind==="Supplier"||p.kind==="Both").length}/><Metric label="Active" value={rows.filter(p=>p.active===true).length}/></div>
    <div className="split section-gap"><div>{canCreate?<Panel title="Add a company party" description="Use one record for customers, suppliers, or organizations that are both."><PartyForm/></Panel>:<Notice kind="warn">Your role can view party records but cannot create them.</Notice>}
      <Panel title="Party list" description="Active and inactive company parties."><DataTable rows={rows} columns={[
        {key:"name",label:"Name"},{key:"kind",label:"Type"},{key:"phone",label:"Phone"},{key:"email",label:"Email"},{key:"address",label:"Address"},
        {key:"active",label:"Status",render:r=>r.active?<span className="tag good">Active</span>:<span className="tag warn">Inactive</span>},
      ]} empty="No customer or supplier records found."/></Panel></div>
      <div><Panel title="Edit party details" description="Expand a record to update its contact details."><div className="notice-list">{rows.map(item=><details key={String(item.id)} className="panel" style={{margin:0,padding:"12px 14px",boxShadow:"none"}}><summary style={{cursor:"pointer",fontWeight:700,fontSize:12}}>{item.name} · {item.kind}</summary><div className="divider"/>{canUpdate?<PartyForm item={item}/>:<p className="small-text">Your role cannot edit party records.</p>}{(item.active===true?canDeactivate:canUpdate)&&<form action={setMasterActive} className="button-row section-gap"><Hidden name="entity" value="parties"/><Hidden name="text_id" value={String(item.id)}/><Hidden name="active" value={item.active===true?"false":"true"}/><button className="button small" type="submit">{item.active===true?"Deactivate party":"Reactivate party"}</button></form>}</details>)}</div></Panel>
      <Panel title="Operational use" description="Party names are recorded on stock and shipment transactions."><Notice>Use consistent names so reports can group purchases, customer-owned material, and dispatches correctly. Deactivation preserves historical transactions.</Notice></Panel></div>
    </div>
  </>;
}
