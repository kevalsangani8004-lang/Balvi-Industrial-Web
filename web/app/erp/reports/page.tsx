import { createClient } from "@/lib/supabase/server";
import { BALVI_COMPANY_ID } from "@/lib/company";
import { CustomReportExporter, ExportButtons } from "@/components/report-exporter";
import { DataTable, Field, Metric, Notice, PageHeader, Panel, formatNumber } from "@/components/ui";
import { PrintButton } from "@/components/print-export";
import { FinishedTabs } from "@/components/finished-tabs";

type Row = Record<string, string | number | boolean | null | undefined>;
const today = new Date().toISOString().slice(0, 10);
const defaultFrom = `${today.slice(0, 8)}01`;

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const params = await searchParams;
  const from = params.from || defaultFrom;
  const to = params.to || today;
  const supabase = await createClient();

  const [
    { data: materialMaster, error: mmErr },
    { data: materials, error: mErr },
    { data: production, error: pErr },
    { data: prodMaster, error: pmErr },
    { data: dispatch, error: dErr },
    { data: finished, error: fErr },
    { data: due, error: cErr },
    { data: products },
  ] = await Promise.all([
    supabase
      .from("materials")
      .select("*")
      .eq("company_id", BALVI_COMPANY_ID)
      .order("code", { ascending: false })
      .limit(3000),
    supabase
      .from("material_transactions")
      .select("*")
      .eq("company_id", BALVI_COMPANY_ID)
      .gte("transaction_date", from)
      .lte("transaction_date", to)
      .order("transaction_date", { ascending: false })
      .limit(5000),
    supabase
      .from("production_entries")
      .select("*")
      .eq("company_id", BALVI_COMPANY_ID)
      .gte("production_date", from)
      .lte("production_date", to)
      .order("production_date", { ascending: false })
      .limit(3000),
    supabase
      .from("production_master_entries")
      .select("*")
      .eq("company_id", BALVI_COMPANY_ID)
      .gte("process_date", from)
      .lte("process_date", to)
      .order("process_date", { ascending: false })
      .limit(3000),
    supabase
      .from("dispatch_entries")
      .select("*")
      .eq("company_id", BALVI_COMPANY_ID)
      .gte("dispatch_date", from)
      .lte("dispatch_date", to)
      .order("dispatch_date", { ascending: false })
      .limit(3000),
    supabase
      .from("finished_stock_transactions")
      .select("*")
      .eq("company_id", BALVI_COMPANY_ID)
      .gte("tx_date", from)
      .lte("tx_date", to)
      .order("tx_date", { ascending: false })
      .limit(5000),
    supabase
      .from("instruments")
      .select("code,name,instrument_type,serial_number,due_date,location,owner,condition")
      .eq("company_id", BALVI_COMPANY_ID)
      .eq("active", true)
      .lte("due_date", to)
      .order("due_date")
      .limit(2000),
    supabase
      .from("finished_products")
      .select("*")
      .eq("company_id", BALVI_COMPANY_ID)
      .eq("active", true)
      .limit(2000),
  ]);

  const mm = (materialMaster ?? []) as Row[];
  const ms = (materials ?? []) as Row[];
  const ps = (production ?? []) as Row[];
  const pme = (prodMaster ?? []) as Row[];
  const ds = (dispatch ?? []) as Row[];
  const fs = (finished ?? []) as Row[];
  const cs = (due ?? []) as Row[];
  const prod = (products ?? []) as Row[];

  const prodMap = new Map(prod.map((p) => [String(p.id), p]));
  const matMap = new Map(mm.map((m) => [String(m.id), m]));
  const errors = [mmErr, mErr, pErr, pmErr, dErr, fErr, cErr].filter(Boolean);

  const prodReport = ps.map((p) => ({
    ...p,
    product_label: `${prodMap.get(String(p.product_id))?.code ?? "?"} · ${prodMap.get(String(p.product_id))?.name ?? "Unknown"}`,
  }));
  const prodMasterReport = pme.map((entry) => ({
    ...entry,
    material_name: matMap.get(String(entry.material_id))?.name ?? "",
    item_to_be_produced: matMap.get(String(entry.material_id))?.item_to_be_produced ?? "",
  }));
  const dispatchReport = ds.map((d) => ({
    ...d,
    product_label: `${prodMap.get(String(d.product_id))?.code ?? "?"} · ${prodMap.get(String(d.product_id))?.name ?? "Unknown"}`,
  }));
  const finishedStockReport = fs.map((t) => ({
    ...t,
    product_label: `${prodMap.get(String(t.product_id))?.code ?? t.product_id} · ${prodMap.get(String(t.product_id))?.name ?? ""}`,
  }));
  const calReport = cs.map((c) => ({
    ...c,
    cal_status: String(c.due_date) < today ? "Overdue" : "Upcoming",
  }));

  const datasets = [
    {
      key: "materials",
      label: "Materials Master (Raw Material)",
      rows: mm as unknown as Record<string, unknown>[],
    },
    {
      key: "material_transactions",
      label: "Raw Material Stock Ledger",
      rows: ms as unknown as Record<string, unknown>[],
    },
    {
      key: "production_master",
      label: "Production Master (Process / Dispatch / Return)",
      rows: prodMasterReport as unknown as Record<string, unknown>[],
    },
    {
      key: "production",
      label: "Production Report (Finished Goods)",
      rows: prodReport as unknown as Record<string, unknown>[],
    },
    {
      key: "dispatch",
      label: "Dispatch Report",
      rows: dispatchReport as unknown as Record<string, unknown>[],
    },
    {
      key: "finished_products",
      label: "Finished Product Master",
      rows: prod as unknown as Record<string, unknown>[],
    },
    {
      key: "finished_stock",
      label: "Finished Stock Activity",
      rows: finishedStockReport as unknown as Record<string, unknown>[],
    },
    {
      key: "calibration",
      label: "Calibration & Instruments",
      rows: calReport as unknown as Record<string, unknown>[],
    },
  ];

  return (
    <>
      <PageHeader
        eyebrow="MANAGEMENT INFORMATION"
        title="Reports"
        description="Review stock movements, production, dispatches, and calibration — export full or filtered reports in CSV or PDF."
        actions={<PrintButton label="Print Page" />}
      />
      <FinishedTabs />

      <Panel title="Report period" description="Choose the date range for operational reports.">
        <form method="get" className="form-grid" style={{ alignItems: "end" }}>
          <Field label="From" name="from" type="date" defaultValue={from} />
          <Field label="To" name="to" type="date" defaultValue={to} />
          <button className="button primary" type="submit">
            Apply dates
          </button>
        </form>
      </Panel>

      <div className="section-gap">
        <Panel
          title="Custom Filtered Report Export (CSV & PDF)"
          description="Pick any report type and filter by item/product (e.g. KM-15), Batch ID, party, process, or location, then download in CSV or PDF."
        >
          <CustomReportExporter datasets={datasets} from={from} to={to} />
        </Panel>
      </div>

      {errors.length > 0 && (
        <Notice kind="warn">
          One or more reports could not load because of database permissions or a missing migration. Open each report again after applying all migrations.
        </Notice>
      )}

      <div className="kpi-row section-gap">
        <Metric label="Produced" value={formatNumber(ps.reduce((s, p) => s + Number(p.quantity_produced ?? 0), 0))} />
        <Metric label="Accepted" value={formatNumber(ps.reduce((s, p) => s + Number(p.accepted_quantity ?? 0), 0))} />
        <Metric label="Rejected" value={formatNumber(ps.reduce((s, p) => s + Number(p.rejected_quantity ?? 0), 0))} />
        <Metric label="Dispatched" value={formatNumber(ds.reduce((s, d) => s + Number(d.quantity ?? 0), 0))} />
      </div>

      <div className="section-gap">
        <Panel
          title="Production report"
          description={`${ps.length} production records between ${from} and ${to}.`}
          actions={
            <ExportButtons
              filename={`balvi-production-${from}-${to}.csv`}
              title="Production Report"
              subtitle={`Period: ${from} to ${to}`}
              rows={prodReport as unknown as Record<string, unknown>[]}
            />
          }
        >
          <DataTable
            rows={prodReport}
            columns={[
              { key: "production_date", label: "Date" },
              { key: "entry_no", label: "Entry" },
              { key: "product_label", label: "Product" },
              { key: "order_ref", label: "Order" },
              { key: "quantity_produced", label: "Produced", render: (r) => formatNumber(r.quantity_produced) },
              { key: "accepted_quantity", label: "Accepted", render: (r) => formatNumber(r.accepted_quantity) },
              { key: "rejected_quantity", label: "Rejected", render: (r) => formatNumber(r.rejected_quantity) },
              { key: "customer", label: "Customer" },
            ]}
            empty="No production in this period."
          />
        </Panel>
      </div>

      <div className="content-grid">
        <Panel
          title="Dispatch report"
          description="Customer shipments in selected period."
          actions={
            <ExportButtons
              filename={`balvi-dispatch-${from}-${to}.csv`}
              title="Dispatch Report"
              subtitle={`Period: ${from} to ${to}`}
              rows={dispatchReport as unknown as Record<string, unknown>[]}
            />
          }
        >
          <DataTable
            rows={dispatchReport}
            columns={[
              { key: "dispatch_date", label: "Date" },
              { key: "dispatch_no", label: "Dispatch" },
              { key: "product_label", label: "Product" },
              { key: "quantity", label: "Quantity", render: (r) => formatNumber(r.quantity) },
              { key: "party", label: "Party" },
              { key: "challan", label: "Challan" },
              { key: "vehicle", label: "Vehicle" },
            ]}
            empty="No dispatch records in this period."
          />
        </Panel>

        <Panel
          title="Calibration due by selected end date"
          description="Includes overdue instruments and upcoming calibration dates through the end date."
          actions={
            <ExportButtons
              filename={`balvi-calibration-due-${to}.csv`}
              title="Calibration Due Report"
              subtitle={`Through: ${to}`}
              rows={calReport as unknown as Record<string, unknown>[]}
            />
          }
        >
          <DataTable
            rows={calReport}
            columns={[
              { key: "code", label: "Code" },
              { key: "name", label: "Instrument" },
              { key: "due_date", label: "Due date" },
              { key: "location", label: "Location" },
              { key: "owner", label: "Responsible" },
              { key: "cal_status", label: "Status" },
            ]}
            empty="No instrument due dates through this date."
          />
        </Panel>
      </div>

      <Panel
        title="Raw material stock ledger"
        description={`Movement activity in the selected period (${ms.length} rows loaded).`}
        actions={
          <ExportButtons
            filename={`balvi-material-ledger-${from}-${to}.csv`}
            title="Raw Material Stock Ledger"
            subtitle={`Period: ${from} to ${to}`}
            rows={ms as unknown as Record<string, unknown>[]}
          />
        }
      >
        <DataTable
          rows={ms}
          columns={[
            { key: "transaction_date", label: "Date" },
            { key: "batch_id", label: "Batch ID", render: (r) => (r.batch_id ? <b>{String(r.batch_id)}</b> : "—") },
            { key: "material_id", label: "Material" },
            { key: "movement", label: "Movement" },
            { key: "quantity", label: "Quantity", render: (r) => formatNumber(r.quantity) },
            { key: "party", label: "Party" },
            { key: "reference", label: "Reference" },
            { key: "source", label: "Source" },
          ]}
          empty="No material movements in this period."
        />
      </Panel>

      <Panel
        title="Finished stock activity"
        description={`${fs.length} finished stock movements in the selected period.`}
        actions={
          <ExportButtons
            filename={`balvi-finished-stock-${from}-${to}.csv`}
            title="Finished Stock Activity"
            subtitle={`Period: ${from} to ${to}`}
            rows={finishedStockReport as unknown as Record<string, unknown>[]}
          />
        }
      >
        <DataTable
          rows={finishedStockReport}
          columns={[
            { key: "tx_date", label: "Date" },
            { key: "tx_no", label: "Reference" },
            { key: "product_label", label: "Product" },
            { key: "tx_type", label: "Activity" },
            { key: "direction", label: "Direction" },
            { key: "quantity", label: "Quantity", render: (r) => formatNumber(r.quantity) },
            { key: "party", label: "Party" },
          ]}
          empty="No finished stock activity in this period."
        />
      </Panel>
    </>
  );
}
