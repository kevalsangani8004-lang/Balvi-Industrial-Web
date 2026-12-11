import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { BALVI_COMPANY_ID } from "@/lib/company";

export default async function DashboardPage() {
  const supabase = await createClient();
  const [materials, instruments, products, productions] = await Promise.all([
    supabase.from("materials").select("id", { count: "exact", head: true }).eq("company_id", BALVI_COMPANY_ID).eq("active", true),
    supabase.from("instruments").select("id", { count: "exact", head: true }).eq("company_id", BALVI_COMPANY_ID).eq("active", true),
    supabase.from("finished_products").select("id", { count: "exact", head: true }).eq("company_id", BALVI_COMPANY_ID).eq("active", true),
    supabase.from("production_entries").select("id", { count: "exact", head: true }).eq("company_id", BALVI_COMPANY_ID),
  ]);
  const cards = [
    ["Active materials", materials.count ?? 0, "/erp/materials", "Inventory"],
    ["Measuring instruments", instruments.count ?? 0, "/erp/calibration", "Calibration"],
    ["Finished products", products.count ?? 0, "/erp/finished-goods", "Finished goods"],
    ["Production entries", productions.count ?? 0, "/erp/production", "Production"],
  ];
  return <>
    <div className="page-heading"><div><p className="eyebrow">COMPANY OVERVIEW</p><h1>Dashboard</h1><p className="muted">Live BALVI ERP records from your shared company database.</p></div><span className="live-pill"><span className="status-dot" />Connected</span></div>
    <section className="stats-grid">{cards.map(([label,value,href,detail])=><Link href={String(href)} className="stat-card" key={String(label)}><span className="stat-detail">{detail}</span><strong>{value}</strong><span>{label}</span></Link>)}</section>
    <section className="content-grid"><article className="panel"><div className="panel-head"><div><h2>ERP modules</h2><p className="muted">Choose a module to continue.</p></div></div><div className="module-grid">{cards.map(([label,,href,detail])=><Link className="module-card" href={String(href)} key={String(href)}><span className="module-symbol">{String(detail).slice(0,1)}</span><strong>{detail}</strong><small>{label}</small></Link>)}</div></article><article className="panel"><div className="panel-head"><div><h2>Shared workspace</h2><p className="muted">Signed-in changes are shared with your BALVI team.</p></div></div><div className="notice info"><b>Protected company access</b><span>Your account and role determine which ERP actions are available. Use Admin & Users to manage authorized accounts.</span></div><div className="quick-links"><Link href="/erp/reports">Open reports <span>→</span></Link><Link href="/erp/manual">Open user manual <span>→</span></Link></div></article></section>
  </>;
}
