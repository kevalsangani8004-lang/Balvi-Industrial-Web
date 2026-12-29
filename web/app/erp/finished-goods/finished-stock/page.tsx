import { createClient } from "@/lib/supabase/server";
import { BALVI_COMPANY_ID } from "@/lib/company";
import { DataTable, Metric, formatNumber, PageHeader, Panel, stockBadge } from "@/components/ui";
import { FinishedTabs } from "@/components/finished-tabs";
import { ExportButtons } from "@/components/report-exporter";

export default async function FinishedStockPage() {
  const supabase = await createClient();
  const [
    { data: products },
    { data: transactions },
    { data: boxes },
    { data: boxItems },
  ] = await Promise.all([
    supabase
      .from("finished_products")
      .select("*")
      .eq("company_id", BALVI_COMPANY_ID)
      .eq("active", true)
      .order("code")
      .limit(2000),
    supabase
      .from("finished_stock_transactions")
      .select("*")
      .eq("company_id", BALVI_COMPANY_ID)
      .limit(5000),
    supabase
      .from("warehouse_boxes")
      .select("id,active")
      .eq("company_id", BALVI_COMPANY_ID)
      .eq("active", true)
      .limit(2000),
    supabase
      .from("warehouse_box_items")
      .select("box_id,product_id,quantity")
      .eq("company_id", BALVI_COMPANY_ID)
      .limit(10000),
  ]);

  const activeBoxIds = new Set((boxes ?? []).map((b) => String(b.id)));
  const balances = new Map<string, number>();
  for (const tx of transactions ?? []) {
    const id = String(tx.product_id);
    balances.set(id, (balances.get(id) ?? 0) + Number(tx.direction ?? 0) * Number(tx.quantity ?? 0));
  }

  const packedInBoxes = new Map<string, number>();
  for (const item of boxItems ?? []) {
    if (!item.product_id || !activeBoxIds.has(String(item.box_id))) continue;
    const id = String(item.product_id);
    packedInBoxes.set(id, (packedInBoxes.get(id) ?? 0) + Number(item.quantity ?? 0));
  }

  const rows = ((products ?? []) as Record<string, unknown>[]).map((p) => {
    const total = balances.get(String(p.id)) ?? 0;
    const inBoxes = packedInBoxes.get(String(p.id)) ?? 0;
    return {
      ...p,
      balance: total,
      in_qr_boxes: inBoxes,
      unpacked: total - inBoxes,
    };
  });

  const totalStockAll = rows.reduce((s, r) => s + Number(r.balance), 0);
  const totalPackedAll = rows.reduce((s, r) => s + Number(r.in_qr_boxes), 0);
  const totalUnpackedAll = totalStockAll - totalPackedAll;

  return (
    <>
      <PageHeader
        eyebrow="PRODUCT CONTROL"
        title="Finished Product Management"
        description="Finished stock linked with active QR storage boxes."
        actions={
          <ExportButtons
            filename="BIC_Finished_Stock.csv"
            title="Finished Stock Report (with QR Boxes)"
            subtitle={`Total: ${formatNumber(totalStockAll)} · In QR Boxes: ${formatNumber(totalPackedAll)} · Unpacked: ${formatNumber(totalUnpackedAll)}`}
            rows={rows}
          />
        }
      />
      <FinishedTabs />
      <div className="kpi-row section-gap">
        <Metric label="Total Finished Stock" value={formatNumber(totalStockAll)} />
        <Metric label="Packed in QR Boxes" value={formatNumber(totalPackedAll)} tone="good" />
        <Metric
          label="Unpacked / Loose Stock"
          value={formatNumber(totalUnpackedAll)}
          tone={totalUnpackedAll < 0 ? "bad" : "warn"}
        />
      </div>
      <Panel
        title="Finished Stock"
        description="Total Stock = Production + Inward − Dispatch. Unpacked = Total Stock − Packed in active QR Boxes."
      >
        <DataTable
          searchPlaceholder="Search records…"
          rows={rows}
          columns={[
            { key: "code", label: "Code" },
            { key: "name", label: "Product" },
            { key: "unit", label: "Unit" },
            {
              key: "balance",
              label: "Total Stock",
              render: (r) => (
                <b>
                  {formatNumber(r.balance)} {String(r.unit ?? "")}
                </b>
              ),
            },
            {
              key: "in_qr_boxes",
              label: "In QR Boxes",
              render: (r) => `${formatNumber(r.in_qr_boxes)} ${String(r.unit ?? "")}`,
            },
            {
              key: "unpacked",
              label: "Unpacked / Loose",
              render: (r) => (
                <b style={{ color: Number(r.unpacked) < 0 ? "var(--red)" : undefined }}>
                  {formatNumber(r.unpacked)} {String(r.unit ?? "")}
                </b>
              ),
            },
            { key: "min_stock", label: "Minimum", render: (r) => formatNumber(r.min_stock) },
            {
              key: "status",
              label: "Status",
              render: (r) => stockBadge(Number(r.balance), Number(r.min_stock)),
            },
          ]}
          empty="No finished products found."
        />
      </Panel>
    </>
  );
}
