import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { BALVI_COMPANY_ID, BALVI_COMPANY_NAME } from "@/lib/company";
import { ErrorNotice, Field, Notice, PageHeader, Panel } from "@/components/ui";
import { saveSettings } from "@/app/erp/actions";

export default async function SettingsPage({searchParams}:{searchParams:Promise<{error?:string;saved?:string}>}){
  const params=await searchParams;const supabase=await createClient();
  const [{data:settings,error},{data:permission}]=await Promise.all([
    supabase.from("erp_settings").select("quantity_precision,negative_stock_policy,updated_at").eq("company_id",BALVI_COMPANY_ID).maybeSingle(),
    supabase.rpc("balvi_has_permission" as never,{p_company_id:BALVI_COMPANY_ID,p_permission_key:"settings.update"} as never),
  ]);
  return <><PageHeader eyebrow="COMPANY CONFIGURATION" title="Settings" description="Company identity, supported quantity precision, and operational settings."/>
    {params.error&&<ErrorNotice error={params.error}/ >}{params.saved&&<div className="notice info">Company settings updated.</div>}{error&&<Notice kind="warn">Settings could not be loaded: {error.message}</Notice>}
    <nav className="workspace-tabs no-print" aria-label="Backup and settings"><Link className="" href="/erp/backup">Backup & Restore</Link><Link className="active" href="/erp/settings">Company Settings</Link></nav>
    <Panel title="Company profile" description="Company-level access is fixed for this ERP deployment."><div className="form-grid"><div className="kpi"><strong style={{fontSize:14}}>{BALVI_COMPANY_NAME}</strong><span>Authorized company</span></div><div className="kpi"><strong style={{fontSize:14}}>Cloud database</strong><span>Supabase PostgreSQL · South Asia</span></div></div><div className="divider"/><Notice>Only active members assigned to BALVI INDUSTRIAL CORPORATION can access these records. Row-level security enforces company membership and role permissions.</Notice></Panel>
    <Panel title="Quantity display" description="Sets the displayed decimal precision for quantity entry and reports.">{permission?<form action={saveSettings} className="form-stack" style={{maxWidth:420}}><Field label="Decimal places" name="quantity_precision" options={["0","2","3","4"]} defaultValue={String(settings?.quantity_precision??3)}/><button className="button primary" type="submit">Save settings</button></form>:<p className="muted">You can view settings but do not have permission to change them.</p>}<div className="divider"/><p className="small-text">Last updated: {settings?.updated_at?new Date(settings.updated_at).toLocaleString():"Not available"}. Stock rules always reject any operation that would create a negative balance.</p></Panel>
  </>;
}

