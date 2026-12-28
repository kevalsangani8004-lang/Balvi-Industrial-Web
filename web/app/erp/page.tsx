import { CsvDownload } from "@/components/csv-download";
import { PrintButton } from "@/components/print-export";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { BALVI_COMPANY_ID } from "@/lib/company";
import { DataTable, Notice, PageHeader, Panel, formatNumber } from "@/components/ui";

type Row = Record<string, string | number | boolean | null | undefined>;

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  const params = await searchParams;
  const today = new Date().toISOString().slice(0, 10);
  const from = params.from || `${today.slice(0, 8)}01`;
  const to = params.to || today;
  const supabase = await createClient();
  const [materials, instruments, transactions, products, production, dispatch, finished] = await Promise.all([
    supabase.from("materials").select("id,code,name,unit,opening_quantity,minimum_quantity,active").eq("company_id", BALVI_COMPANY_ID).eq("active", true).limit(3000),
    supabase.from("instruments").select("id,due_date,active").eq("company_id", BALVI_COMPANY_ID).eq("active", true).limit(3000),
    supabase.from("material_transactions").select("id,material_id,transaction_date,movement,quantity,party,reference").eq("company_id", BALVI_COMPANY_ID).order("transaction_date", { ascending: false }).limit(5000),
    supabase.from("finished_products").select("id,code,name,min_stock,ownership,owner_party,active").eq("company_id", BALVI_COMPANY_ID).eq("active", true).limit(3000),
    supabase.from("production_entries").select("accepted_quantity,rejected_quantity,production_date,reversed_at").eq("company_id", BALVI_COMPANY_ID).gte("production_date", from).lte("production_date", to).limit(10000),
    supabase.from("dispatch_entries").select("quantity,dispatch_date,reversed_at").eq("company_id", BALVI_COMPANY_ID).gte("dispatch_date", from).lte("dispatch_date", to).limit(10000),
    supabase.from("finished_stock_transactions").select("product_id,direction,quantity,ownership,owner_party").eq("company_id", BALVI_COMPANY_ID).limit(5000),
  ]);
  const mats = (materials.data ?? []) as Row[], txs = (transactions.data ?? []) as Row[], inst = (instruments.data ?? []) as Row[], ps = (products.data ?? []) as Row[];
  const balances = new Map(mats.map(m => [String(m.id), Number(m.opening_quantity ?? 0)]));
  for (const t of txs) balances.set(String(t.material_id), (balances.get(String(t.material_id)) ?? 0) + (t.movement === "Inward" ? 1 : -1) * Number(t.quantity ?? 0));
  const dueLimit = new Date(`${today}T00:00:00Z`); dueLimit.setUTCDate(dueLimit.getUTCDate() + 30); const soon = dueLimit.toISOString().slice(0, 10);
  const overdue = inst.filter(i => i.due_date && String(i.due_date) < today).length;
  const dueSoon = inst.filter(i => i.due_date && String(i.due_date) >= today && String(i.due_date) <= soon).length;
  const lowMaterials = mats.filter(m => (balances.get(String(m.id)) ?? 0) <= Number(m.minimum_quantity ?? 0));
  const total = [...balances.values()].reduce((a, b) => a + b, 0);
  const cards = [
    { label: "Material Items", value: mats.length, sub: "Unique material records", tone: "", href: "/erp/materials" },
    { label: "Total Stock Quantity", value: formatNumber(total), sub: "Sum of listed quantities (mixed units)", tone: "good", href: "/erp/materials#ledger" },
    { label: "Low Stock Alerts", value: lowMaterials.length, sub: "At or below reorder level", tone: "warn", href: "/erp/materials#ledger" },
    { label: "Transactions", value: txs.length, sub: "Inward and outward entries", tone: "purple", href: "/erp/materials#transactions" },
    { label: "Overdue Calibration", value: overdue, sub: "Click to review instruments", tone: "bad", href: "/erp/calibration" },
    { label: "Calibration Due Soon", value: dueSoon, sub: "Due within 30 days", tone: "warn", href: "/erp/calibration" },
  ];
  const materialMap = new Map(mats.map(m => [String(m.id), m]));
  const recent = txs.slice(0, 12).map(t => ({ ...t, material: `${materialMap.get(String(t.material_id))?.code ?? t.material_id} · ${materialMap.get(String(t.material_id))?.name ?? ""}`, unit: materialMap.get(String(t.material_id))?.unit }));
  const activeProduction = ((production.data ?? []) as Row[]).filter(p => !p.reversed_at);
  const accepted = activeProduction.reduce((n, p) => n + Number(p.accepted_quantity ?? 0), 0);
  const rejected = activeProduction.reduce((n, p) => n + Number(p.rejected_quantity ?? 0), 0);
  const shipped = ((dispatch.data ?? []) as Row[]).filter(d => !d.reversed_at).reduce((n, d) => n + Number(d.quantity ?? 0), 0);
  const stock = new Map<string, number>();
  for (const t of (finished.data ?? []) as Row[]) { const key = `${t.product_id}|${t.ownership}|${t.owner_party ?? ""}`; stock.set(key, (stock.get(key) ?? 0) + Number(t.direction) * Number(t.quantity)); }
  const productStock: (Row & { balance: number })[] = ps.map(p => ({ ...p, balance: stock.get(`${p.id}|${p.ownership}|${p.owner_party ?? ""}`) ?? 0 }));
  const fgCards = [
    { label: "Finished Products", value: ps.length, tone: "", sub: "Product register", href: "/erp/finished-goods" },
    { label: "Accepted Production", value: formatNumber(accepted), tone: "good", sub: "Selected period", href: "/erp/production" },
    { label: "Finished Goods Dispatched", value: formatNumber(shipped), tone: "purple", sub: "Selected period", href: "/erp/dispatch" },
    { label: "Low Stock Products", value: productStock.filter(p => p.balance > 0 && p.balance <= Number(p.min_stock)).length, tone: "warn", sub: "Current stock", href: "/erp/finished-goods/finished-stock" },
    { label: "Out of Stock Products", value: productStock.filter(p => p.balance <= 0).length, tone: "bad", sub: "Current stock", href: "/erp/finished-goods/finished-stock" },
    { label: "Rejected Quantity", value: formatNumber(rejected), tone: "bad", sub: "Selected period", href: "/erp/production" },
  ];
  const errors = [materials.error, instruments.error, transactions.error, products.error, production.error, dispatch.error, finished.error].filter(Boolean);
  return <>
    <PageHeader title="Overview" description="Live view of your material inventory" actions={<><CsvDownload filename={`BIC_Dashboard_${today}.csv`} rows={cards.map(card=>({metric:card.label,value:card.value,detail:card.sub}))}/><PrintButton label="Print / PDF"/></>} />
    {errors.length > 0 && <Notice kind="warn">Some dashboard totals could not be loaded. Check your connection and access permissions.</Notice>}
    <section className="stats-grid" aria-label="Material and calibration summary">{cards.map(card => <Link key={card.label} href={card.href} className={`stat-card ${card.tone ? `tone-${card.tone}` : ""}`}><span className="metric-label">{card.label}</span><strong>{card.value}</strong><span className="metric-description">{card.sub}</span></Link>)}</section>
    <Panel title="Finished Goods Overview" description="Finished production, dispatch and stock alerts" actions={<form method="get" className="period-filter"><label>From<input type="date" name="from" aria-label="Finished goods period start" defaultValue={from} required /></label><label>To<input type="date" name="to" aria-label="Finished goods period end" defaultValue={to} required /></label><button type="submit" className="button small">Apply</button></form>}>
      <div className="stats-grid finished-summary">{fgCards.map(card => <Link key={card.label} href={card.href} className={`stat-card ${card.tone ? `tone-${card.tone}` : ""}`}><span className="metric-label">{card.label}</span><strong>{card.value}</strong><span className="metric-description">{card.sub}</span></Link>)}</div>
    </Panel>
    <div className="dashboard-columns">
      <Panel title="Low Stock / Reorder Alerts"><DataTable rows={lowMaterials.map(m => ({ ...m, balance: balances.get(String(m.id)) ?? 0 }))} columns={[{ key: "code", label: "Code" }, { key: "name", label: "Material" }, { key: "balance", label: "Available", render: r => `${formatNumber(r.balance)} ${String(r.unit ?? "")}` }, { key: "minimum_quantity", label: "Minimum" }]} empty="No low-stock alerts. Add materials and set reorder levels to enable alerts." /></Panel>
      <Panel title="Recent Stock Movements"><DataTable rows={recent} columns={[{ key: "transaction_date", label: "Date" }, { key: "material", label: "Material" }, { key: "movement", label: "Type" }, { key: "quantity", label: "Quantity", render: r => `${formatNumber(r.quantity)} ${String(r.unit ?? "")}` }]} empty="No stock movements recorded yet." /><div className="quicklinks"><Link className="button" href="/erp/materials#transactions">Record movement</Link><Link className="button" href="/erp/materials#ledger">Open stock ledger</Link></div></Panel>
    </div>
    <Panel title="Getting Started"><Notice>Start by adding your materials in <b>Materials Master</b>. Then record every purchase/receipt as Inward and every issue/dispatch/use as Outward. Current stock is calculated automatically.</Notice><div className="quicklinks"><Link className="button" href="/erp/materials#new-material">＋ Add first material</Link><Link className="button" href="/erp/materials#transactions">⇄ Record stock movement</Link><Link className="button" href="/erp/backup">↧ Set up backup</Link><Link className="button" href="/erp/calibration">◷ Review calibrations</Link></div></Panel>
  </>;
}
