import Image from "next/image";
import QRCode from "qrcode";
import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { BALVI_COMPANY_ID } from "@/lib/company";
import { DataTable, ErrorNotice, Hidden, Metric, PageHeader, Panel, formatNumber } from "@/components/ui";
import { FinishedTabs } from "@/components/finished-tabs";
import { WarehouseBoxEditor } from "@/components/warehouse-box-editor";
import { WarehouseCameraScanner } from "@/components/warehouse-qr";
import { PrintButton } from "@/components/print-export";
import { setWarehouseBoxActive } from "@/app/erp/actions";

export default async function FinishedQrBoxesPage({
  searchParams,
}: {
  searchParams: Promise<{ box?: string; error?: string; saved?: string }>;
}) {
  const params = await searchParams;
  const supabase = await createClient();
  const requestHeaders = await headers();
  const proto = requestHeaders.get("x-forwarded-proto");
  const host = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host");
  const deploymentOrigin = host ? `${proto ?? "https"}://${host}` : "";
  const baseUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? deploymentOrigin).replace(/\/$/, "");

  const [{ data: boxes }, { data: items }, { data: products }, { data: transactions }] =
    await Promise.all([
      supabase
        .from("warehouse_boxes")
        .select("*")
        .eq("company_id", BALVI_COMPANY_ID)
        .order("name")
        .limit(2000),
      supabase
        .from("warehouse_box_items")
        .select("*")
        .eq("company_id", BALVI_COMPANY_ID)
        .limit(10000),
      supabase
        .from("finished_products")
        .select("id,code,name,unit")
        .eq("company_id", BALVI_COMPANY_ID)
        .eq("active", true)
        .order("code")
        .limit(2000),
      supabase
        .from("finished_stock_transactions")
        .select("product_id,direction,quantity")
        .eq("company_id", BALVI_COMPANY_ID)
        .limit(5000),
    ]);

  const boxRows = boxes ?? [];
  const itemRows = items ?? [];
  const activeBoxIds = new Set(boxRows.filter((b) => b.active).map((b) => String(b.id)));

  const stockBalances = new Map<string, number>();
  for (const tx of transactions ?? []) {
    const pid = String(tx.product_id);
    stockBalances.set(pid, (stockBalances.get(pid) ?? 0) + Number(tx.direction ?? 0) * Number(tx.quantity ?? 0));
  }

  const packedByProduct = new Map<string, number>();
  for (const item of itemRows) {
    if (!item.product_id || !activeBoxIds.has(String(item.box_id))) continue;
    const pid = String(item.product_id);
    packedByProduct.set(pid, (packedByProduct.get(pid) ?? 0) + Number(item.quantity ?? 0));
  }

  const stockSummary = ((products ?? []) as { id: number; code: string; name: string; unit: string }[]).map((p) => {
    const total = stockBalances.get(String(p.id)) ?? 0;
    const packed = packedByProduct.get(String(p.id)) ?? 0;
    return {
      ...p,
      unit: p.unit || "PCS",
      total_stock: total,
      packed_qty: packed,
      available_to_pack: total - packed,
    };
  });

  const productOptions = stockSummary.map((p) => ({
    id: p.id,
    code: p.code,
    name: `${p.name} (Available: ${formatNumber(p.available_to_pack)} ${p.unit})`,
    unit: p.unit,
  }));

  const selected = boxRows.find((b) => String(b.id) === String(params.box ?? ""));
  const selectedLines = selected
    ? itemRows
        .filter((i) => i.box_id === selected.id)
        .map((i) => ({
          product_id: String(i.product_id ?? ""),
          product_name: String(i.product_name),
          quantity: Number(i.quantity),
          unit: String(i.unit || ""),
        }))
    : [];

  const labels = await Promise.all(
    boxRows.map(async (box) => {
      const payload = `${baseUrl}/erp/warehouse/scan?box=${encodeURIComponent(String(box.id))}`;
      const lines = itemRows.filter((i) => i.box_id === box.id);
      const totalQty = lines.reduce((sum, i) => sum + Number(i.quantity ?? 0), 0);
      return {
        ...box,
        lineCount: lines.length,
        totalQty,
        qr: await QRCode.toDataURL(payload, { width: 220, margin: 1, errorCorrectionLevel: "M" }),
      };
    }),
  );

  const totalActiveBoxes = boxRows.filter((b) => b.active).length;
  const totalPackedQty = [...packedByProduct.values()].reduce((s, n) => s + n, 0);

  return (
    <>
      <PageHeader
        eyebrow="PRODUCT CONTROL"
        title="Finished Product Management"
        description="Create and manage QR storage boxes linked directly to Finished Stock."
        actions={
          <>
            <WarehouseCameraScanner />
            <PrintButton label="Print box QR" />
          </>
        }
      />
      {params.error && <ErrorNotice error={params.error} />}
      {params.saved && (
        <div className="notice info">QR box saved and stock balance updated.</div>
      )}
      <FinishedTabs />

      <div className="kpi-row section-gap">
        <Metric label="Active QR Boxes" value={totalActiveBoxes} />
        <Metric label="Total Qty Packed in Boxes" value={formatNumber(totalPackedQty)} tone="good" />
      </div>

      <div className="dashboard-split">
        <Panel
          title={selected ? "Edit QR box" : "Create QR box"}
          description="Quantities are checked against available unpacked Finished Stock."
        >
          <WarehouseBoxEditor
            products={productOptions}
            box={
              selected
                ? {
                    id: String(selected.id),
                    name: String(selected.name),
                    location: String(selected.location || ""),
                    items: selectedLines,
                  }
                : undefined
            }
          />
        </Panel>
        <Panel title="Open QR box" description="Enter the box ID to edit it.">
          <form method="get" className="form-grid" style={{ alignItems: "end" }}>
            <label className="field">
              <span>Box ID</span>
              <input name="box" defaultValue={params.box ?? ""} placeholder="BOX-0000000000" />
            </label>
            <button className="button" type="submit">
              Open box
            </button>
          </form>
        </Panel>
      </div>

      <Panel
        title="Finished Stock vs QR Boxes"
        description="Live unpacked stock available to pack into new or existing QR boxes."
      >
        <DataTable
          searchPlaceholder="Search product code or name…"
          rows={stockSummary as unknown as Record<string, unknown>[]}
          columns={[
            { key: "code", label: "Code" },
            { key: "name", label: "Product" },
            { key: "total_stock", label: "Total Stock", render: (r) => `${formatNumber(r.total_stock)} ${String(r.unit)}` },
            { key: "packed_qty", label: "In Active QR Boxes", render: (r) => `${formatNumber(r.packed_qty)} ${String(r.unit)}` },
            {
              key: "available_to_pack",
              label: "Available to Pack",
              render: (r) => (
                <b style={{ color: Number(r.available_to_pack) < 0 ? "var(--red)" : undefined }}>
                  {formatNumber(r.available_to_pack)} {String(r.unit)}
                </b>
              ),
            },
          ]}
          empty="No finished products found."
        />
      </Panel>

      <Panel title="QR Box Inventory" description={`${labels.length} boxes`}>
        {labels.length ? (
          <div className="qr-label-grid">
            {labels.map((box) => (
              <article className="qr-label" key={String(box.id)}>
                <Image
                  unoptimized
                  src={box.qr}
                  alt={`QR code for ${String(box.name)}`}
                  width={160}
                  height={160}
                />
                <div>
                  <b>{String(box.id)}</b>
                  <strong>{String(box.name)}</strong>
                  <span>{String(box.location || "No location")}</span>
                  <span>
                    {box.lineCount} product lines · {formatNumber(box.totalQty)} qty
                  </span>
                </div>
                <div className="box-label-actions">
                  <a
                    className="button small"
                    href={`/erp/finished-goods/qr-boxes?box=${encodeURIComponent(String(box.id))}`}
                  >
                    Edit
                  </a>
                  <form action={setWarehouseBoxActive}>
                    <Hidden name="box_id" value={String(box.id)} />
                    <Hidden name="active" value={box.active ? "false" : "true"} />
                    <button className="button small" type="submit">
                      {box.active ? "Deactivate" : "Activate"}
                    </button>
                  </form>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="empty-state">No QR boxes created.</div>
        )}
      </Panel>

      <Panel title="All QR boxes">
        <DataTable
          searchPlaceholder="Search records…"
          rows={labels.map((b) => ({
            id: b.id,
            name: b.name,
            location: b.location,
            lineCount: b.lineCount,
            totalQty: b.totalQty,
            active: b.active,
          }))}
          columns={[
            { key: "id", label: "Box ID" },
            { key: "name", label: "Box name" },
            { key: "location", label: "Location" },
            { key: "lineCount", label: "Product Lines" },
            { key: "totalQty", label: "Total Qty", render: (r) => formatNumber(r.totalQty) },
            {
              key: "active",
              label: "Status",
              render: (r) =>
                r.active ? (
                  <span className="tag good">Active</span>
                ) : (
                  <span className="tag warn">Inactive</span>
                ),
            },
          ]}
          empty="No boxes created."
        />
      </Panel>
    </>
  );
}
