YªçŠx-®éÜj×¢ëiºÚ+Š§j[h‘éÜ¢éíóS¢Ö¥¢ëiºÙbë5import { createClient } from "@/lib/supabase/server";
import { BALVI_COMPANY_ID, BALVI_COMPANY_NAME } from "@/lib/company";
import { ErrorNotice, Field, Notice, PageHeader, Panel } from "@/components/ui";
import { saveSettings } from "@/app/erp/actions";

export default async function SettingsPage({searchParams}:{searchParams:Promise<{error?:string;saved?:string}>}){
  conçİm¢G§²ÚîÆ­yÒ>Save settings</button></form>:<p className="muted">You can view settings but do not have permission to change them.</p>}<div className="divider"/><p className="small-text">Last updated: {settings?.updated_at?new Date(settings.updated_at).toLocaleString():"Not available"}. Stock rules always reject any operation that would create a negative balance.</p></Panel>
  </>;
}
