YªçŠx-®éÜj×¢ëiºÚ+Š§j[h‘éÜ¢éí÷^“¢Ö¥¢ëiºÙbë5import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { BALVI_COMPANY_ID } from "@/lib/company";

export default async function DashboardPage() {
  const supabase = await createClient();
  const [materials, instruments, products, productions] = await Promise.all([
    supabase.from("materials").select("id", { count: "exact", head: true ë®­¢G§²ÚîÆ­yÝe="notice info"><b>Protected company access</b><span>Your account and role determine which ERP actions are available. Use Admin & Users to manage authorized accounts.</span></div><div className="quick-links"><Link href="/erp/reports">Open reports <span>â†’</span></Link><Link href="/erp/manual">Open user manual <span>â†’</span></Link></div></article></section>
  </>;
}
