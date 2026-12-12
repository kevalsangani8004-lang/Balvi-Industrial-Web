import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { BALVI_COMPANY_ID } from "@/lib/company";
import { AppShell } from "@/components/app-shell";

async function loadErpIdentity(userId: string) {
  const supabase = await createClient();
  const [{ data: membership }, { data: company }] = await Promise.all([
    supabase.from("company_memberships").select("display_name,status,role_id").eq("company_id", BALVI_COMPANY_ID).eq("user_id", userId).maybeSingle(),
    supabase.from("companies").select("legal_name").eq("id", BALVI_COMPANY_ID).maybeSingle(),
  ]);
  if (membership?.status !== "active" || !company) return null;
  const { data: role } = await supabase.from("company_roles").select("role_key,display_name").eq("company_id", BALVI_COMPANY_ID).eq("id", membership.role_id).maybeSingle();
  return { membership, company, role };
}

export default async function ErpLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const supabase = await createClient();
  const { data: verified } = await supabase.auth.getClaims();
  const claims = verified?.claims;
  if (!claims?.sub) redirect("/sign-in");

  const identity = await loadErpIdentity(claims.sub);
  if (!identity) redirect("/sign-in?access=inactive");
  const { membership, company, role } = identity;

  return <AppShell displayName={membership.display_name} companyName={company.legal_name} roleKey={role?.role_key ?? "viewer"} roleName={role?.display_name ?? "Company user"}>{children}</AppShell>;
}
