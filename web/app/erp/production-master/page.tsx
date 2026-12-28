import { createClient } from "@/lib/supabase/server";
import { BALVI_COMPANY_ID } from "@/lib/company";
import { ChoiceField, DataTable, ErrorNotice, Field, Hidden, Metric, Notice, PageHeader, Panel, formatNumber } from "@/components/ui";
import { postProductionMaster, saveProductionLocation } from "@/app/erp/actions";
import { ProductionLocationField } from "@/components/production-master-location";
import { ExportButtons } from "@/components/report-exporter";

type Row = Record<string, string | number | boolean | null | undefined>;
const today = new Date().toISOString().slice(0, 10);

const PROCESS_OPTIONS = [
  "cutting",
  "draw/punch",
  "Forging",
  "heat treatment",
  "annealing",
  "turning",
  "plating",
  "marking",
  "packing",
];

const DEFAULT_LOCATIONS = ["Unit 3", "Arrow Industries", "Balaji engineering"];

export default async function ProductionMasterPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; saved?: string }>;
}) {
  const params = await searchParams;
  const supabase = await createClient();

  const [
    { data: materials, error: materialError },
    { data: locations, error: locationError },
    { data: entries, error: entryError },
  ] = await Promise.all([
    supabase
      .from("materials")
      .select("id,code,name,unit,party_name,item_to_be_produced")
      .eq("company_id", BALVI_COMPANY_ID)
      .eq("active", true)
      .order("code", { ascending: false })
      .limit(2000),
    supabase
      .from("production_master_locations")
      .select("id,name")
      .eq("company_id", BALVI_COMPANY_ID)
      .order("name")
      .limit(500),
    supabase
      .from("production_master_entries")
      .select("*")
      .eq("company_id", BALVI_COMPANY_ID)
      .order("process_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(1000),
  ]);

  const ms = (materials ?? []) as Row[];
  const list = (entries ?? []) as Row[];
  const materialMap = new Map(ms.map((m) => [String(m.id), m]));

  const locationSet = new Set<string>(DEFAULT_LOCATIONS);
  for (const loc of (locations ?? []) as Row[]) {
    const name = String(loc.name ?? "").trim();
    if (name) locationSet.add(name);
  }
  const locationOptions = [...locationSet];

  const batchChoices = ms.map((m) => ({
    value: String(m.id),
    label: `${m.code} · ${m.name}${m.item_to_be_produced ? ` → ${m.item_to_be_produced}` : ""}`,
  }));

  const token = crypto.randomUUID();
  const totalDispatched = list
    .filter((r) => String(r.entry_type ?? "Dispatched") === "Dispatched")
    .reduce((sum, r) => sum + Number(r.pieces ?? 0), 0);
  const totalReturned = list
    .filter((r) => String(r.entry_type ?? "") === "Returned")
    .reduce((sum, r) => sum + Number(r.pieces ?? 0), 0);
  const totalPending = totalDispatched - totalReturned;

  const balanceMap = new Map<
    string,
    {
      batch_id: string;
      material_name: string;
      process_name: string;
      process_location: string;
      dispatched: number;
      returned: number;
    }
  >();
  for (const entry of list) {
    const key = `${entry.material_id}|${entry.process_name}|${entry.process_location}`;
    const mat = materialMap.get(String(entry.material_id));
    const current = balanceMap.get(key) ?? {
      batch_id: String(entry.batch_id ?? ""),
      material_name: String(mat?.name ?? "—"),
      process_name: String(entry.process_name ?? ""),
      process_location: String(entry.process_location ?? ""),
      dispatched: 0,
      returned: 0,
    };
    const pcs = Number(entry.pieces ?? 0);
    if (String(entry.entry_type ?? "Dispatched") === "Returned") {
      current.returned += pcs;
    } else {
      current.dispatched += pcs;
    }
    balanceMap.set(key, current);
  }
  const balanceRows = [...balanceMap.values()].map((b) => ({
    ...b,
    pending: b.dispatched - b.returned,
  }));

  return (
    <>
      <PageHeader
        eyebrow="SHOP FLOOR"
        title="Production Master"
        description="Select a raw material batch ID, assign the process and location, and record pieces, challan, and bill details."
        actions={
          <ExportButtons
            filename={`BIC_Production_Master_${today}.csv`}
            title="Production Master Report"
            subtitle={`Dispatched: ${formatNumber(totalDispatched)} · Returned: ${formatNumber(totalReturned)} · Pending: ${formatNumber(totalPending)}`}
            rows={list as unknown as Record<string, unknown>[]}
          />
        }
      />
      {params.error && <ErrorNotice error={params.error} />}
      {params.saved && <div className="notice info">Saved successfully.</div>}
      {(materialError || locationError || entryError) && (
        <Notice kind="warn">
          Some Production Master data could not be loaded:{" "}
          {(materialError ?? locationError ?? entryError)?.message}. Apply the Production Master SQL migration in Supabase.
        </Notice>
      )}

      <div className="kpi-row section-gap">
        <Metric label="Total Dispatched" value={formatNumber(totalDispatched)} />
        <Metric label="Total Returned" value={formatNumber(totalReturned)} tone="good" />
        <Metric label="Pending Balance" value={formatNumber(totalPending)} tone={totalPending > 0 ? "warn" : "good"} />
        <Metric label="Process locations" value={locationOptions.length} />
      </div>

      <form id="add-production-location-form" action={saveProductionLocation} />

      <div className="operation-workspace section-gap">
        <div>
          <Panel
            title="New Production Process Entry"
            description="Choose a raw material by Batch ID and log the process stage."
          >
            {batchChoices.length ? (
              <form action={postProductionMaster} className="form-stack">
                <Hidden name="idempotency_key" value={token} />
                <div className="form-grid">
                  <Field
                    label="Entry Type *"
                    name="entry_type"
                    options={["Dispatched", "Returned"]}
                    defaultValue="Dispatched"
                    required
                  />
                  <ChoiceField
                    label="Material Batch ID *"
                    name="material_id"
                    choices={batchChoices}
                    required
                  />
                  <Field
                    label="Process *"
                    name="process_name"
                    options={PROCESS_OPTIONS}
                    required
                  />
                  <ProductionLocationField locations={locationOptions} />
                  <Field
                    label="Pieces for Process *"
                    name="pieces"
                    type="number"
                    min="0.000001"
                    step="0.000001"
                    required
                  />
                  <Field
                    label="Date *"
                    name="process_date"
                    type="date"
                    defaultValue={today}
                    required
                  />
                  <Field label="Challan No." name="challan_no" placeholder="e.g. CH-001" />
                  <Field label="Bill No." name="bill_no" placeholder="e.g. BILL-001" />
                  <Field label="Remarks" name="remarks" />
                </div>
                <div className="form-actions">
                  <button className="button" type="reset">
                    Clear
                  </button>
                  <button className="button primary" type="submit">
                    Save Production Entry
                  </button>
                </div>
              </form>
            ) : (
              <Notice kind="warn">
                Add a raw material in Materials Master first so its Batch ID appears here.
              </Notice>
            )}
          </Panel>
        </div>

        <div>
          <Panel
            title="Dispatched vs Returned Balance"
            description="Pending pieces calculated as Dispatched minus Returned per Batch ID, Process, and Location."
          >
            <DataTable
              searchPlaceholder="Search batch ID, process, location…"
              filters={[
                { key: "process_name", label: "All processes" },
                { key: "process_location", label: "All locations" },
              ]}
              rows={balanceRows}
              columns={[
                { key: "batch_id", label: "Batch ID", render: (r) => <b>{String(r.batch_id)}</b> },
                { key: "material_name", label: "Material" },
                { key: "process_name", label: "Process" },
                { key: "process_location", label: "Location" },
                { key: "dispatched", label: "Dispatched", render: (r) => formatNumber(r.dispatched) },
                { key: "returned", label: "Returned", render: (r) => formatNumber(r.returned) },
                {
                  key: "pending",
                  label: "Pending",
                  render: (r) => <b>{formatNumber(r.pending)}</b>,
                },
                {
                  key: "status",
                  label: "Status",
                  render: (r) =>
                    Number(r.pending) <= 0 ? (
                      <span className="tag good">Completed</span>
                    ) : (
                      <span className="tag warn">Pending</span>
                    ),
                },
              ]}
              empty="No process balances yet."
            />
          </Panel>

          <Panel
            title="Production Master History"
            description="Latest dispatch and return entries first."
          >
            <DataTable
              searchPlaceholder="Search batch ID, process, location, challan, bill…"
              filters={[
                { key: "entry_type", label: "All types" },
                { key: "process_name", label: "All processes" },
                { key: "process_location", label: "All locations" },
              ]}
              rows={list.map((entry) => {
                const mat = materialMap.get(String(entry.material_id));
                return {
                  ...entry,
                  entry_type: String(entry.entry_type ?? "Dispatched"),
                  material_name: mat?.name ?? "—",
                };
              })}
              columns={[
                { key: "process_date", label: "Date" },
                {
                  key: "entry_type",
                  label: "Type",
                  render: (r) => (
                    <span className={`tag ${r.entry_type === "Returned" ? "good" : "warn"}`}>
                      {String(r.entry_type)}
                    </span>
                  ),
                },
                { key: "batch_id", label: "Batch ID", render: (r) => <b>{String(r.batch_id)}</b> },
                { key: "material_name", label: "Material" },
                { key: "process_name", label: "Process" },
                { key: "process_location", label: "Location" },
                { key: "pieces", label: "Pieces", render: (r) => formatNumber(r.pieces) },
                { key: "challan_no", label: "Challan No." },
                { key: "bill_no", label: "Bill No." },
                { key: "remarks", label: "Remarks" },
              ]}
              empty="No production master entries recorded yet."
            />
          </Panel>
        </div>
      </div>
    </>
  );
}
