import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { BALVI_COMPANY_ID } from "@/lib/company";
import { Notice, PageHeader, Panel } from "@/components/ui";
import { PrintButton } from "@/components/print-export";

export default async function BackupPage(){
  const supabase=await createClient();const {data:allowed}=await supabase.rpc("balvi_has_permission" as never,{p_company_id:BALVI_COMPANY_ID,p_permission_key:"users.manage"} as never);
  return <><PageHeader eyebrow="DATA PROTECTION" title="Backup & Restore" description="Download a complete company data snapshot and follow the controlled recovery procedure." actions={<PrintButton/>}/>
    <nav className="workspace-tabs no-print" aria-label="Backup and settings"><Link className="active" href="/erp/backup">Backup & Restore</Link><Link className="" href="/erp/settings">Company Settings</Link></nav>
    <Panel title="Company data backup" description="The backup contains all company tables returned by PostgreSQL row-level security, including stock ledgers, calibration, production, finished goods, dispatch, users, roles and settings.">
      {allowed?<><a className="button primary" href="/api/backup">Download complete BALVI backup (.json)</a><div className="divider"/><Notice kind="warn">Store the downloaded file in a restricted, encrypted location. It includes company records and user identifiers. The download is available only to administrators.</Notice></>:<Notice kind="error">Only an account with user-management permission can create a full company backup.</Notice>}
    </Panel>
    <Panel title="Restore procedure" description="Restores must preserve referential integrity and avoid overwriting newer cloud activity."><ol style={{fontSize:12,lineHeight:1.8,paddingLeft:22}}><li>Pause user access during a full database restore.</li><li>Use the deployment operator’s Supabase CLI procedure in <Link href="/manual#backup-restore" style={{color:"var(--green)",fontWeight:700}}>the backup and restore guide</Link> to restore the encrypted PostgreSQL backup into the same schema version.</li><li>Apply pending migrations and verify row counts, ledger balances, company membership, and the administrator login before reopening access.</li><li>Keep the pre-restore backup until the owner signs off on the restored records.</li></ol><Notice>JSON exports are for review and portable snapshots. They are not a direct database restore file; do not upload them into SQL or production tables.</Notice></Panel>
  </>;
}

