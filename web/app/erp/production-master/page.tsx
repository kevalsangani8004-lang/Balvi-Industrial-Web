import { createClient } from "@/lib/supabase/server";
import { BALVI_COMPANY_ID } from "@/lib/company";
import { ChoiceField, DataTable, ErrorNotice, Field, Hidden, Metric, Notice, PageHeader, Panel, formatNumber } from "@/components/ui";
import { postProductionMaster, saveProductionLocation } from "@/app/erp/actions";
import { ProductionLocationField } from "@/components/production-master-location";
import { CsvDownload } from "@/components/csv-download";
import { PrintButton } from "@/components/print-export";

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
  const totalPieces = list.reduce((sum, r) => sum + Number(r.pieces ?? 0), 0);

  return (
    <>
      <PageHeader
        eyebrow="SHOP FLOOR"
        title="Production Master"
        description="Select a raw material batch ID, assign the process and location, and record pieces, challan, and bill details."
        actions={
          <>
            <CsvDownload
              filename="BIC_Production_Master.csv"
              rows={list as unknown as Record<string, unknown>[]}
            />
            <PrintButton />
          </>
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
        <Metric label="Process entries" value={list.length} />
        <Metric label="Total pieces processed" value={formatNumber(totalPieces)} />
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
            title="Production Master History"
            description="Latest process entries first."
          >
            <DataTable
              searchPlaceholder="Search batch ID, process, location, challan, bill…"
              filters={[
                { key: "process_name", label: "All processes" },
                { key: "process_location", label: "All locations" },
              ]}
              rows={list.map((entry) => {
                const mat = materialMap.get(String(entry.material_id));
                return {
                  ...entry,
                  material_name: mat?.name ?? "—",
                };
              })}
              columns={[
                { key: "process_date", label: "Date" },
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
