YªçŠx-®éÜj×¢ëiºÚ+Š§j[h‘éÜ¢éíãn¢Ö¥¢ëiºÙbë5import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { BALVI_COMPANY_ID } from "@/lib/company";
import { AppShell } from "@/components/app-shell";

export default async function ErpLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const supabase = await createClient();
  const { data: verified } = await su×¾-¢G§²ÚîÆ­yĞconst { data: role } = await supabase.from("company_roles").select("role_key,display_name").eq("company_id", BALVI_COMPANY_ID).eq("id", membership.role_id).maybeSingle();

  return <AppShell displayName={membership.display_name} companyName={company.legal_name} roleKey={role?.role_key ?? "viewer"} roleName={role?.display_name ?? "Company user"}>{children}</AppShell>;
}
