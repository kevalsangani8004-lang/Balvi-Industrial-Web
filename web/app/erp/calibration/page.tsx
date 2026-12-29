import { createClient } from "@/lib/supabase/server";
import { BALVI_COMPANY_ID } from "@/lib/company";
import { ChoiceField, DataTable, ErrorNotice, Field, Hidden, Metric, Notice, PageHeader, Panel } from "@/components/ui";
import { saveCalibration, saveInstrument, setMasterActive } from "@/app/erp/actions";
import { CsvDownload } from "@/components/csv-download";
import { PrintButton } from "@/components/print-export";
import { InstrumentActionsMenu } from "@/components/instrument-actions-menu";

type Row = Record<string,string|number|boolean|null|undefined>;
const today = new Date().toISOString().slice(0,10);
const INSTRUMENT_TYPES = [
  "Vernier Caliper",
  "Micrometer",
  "Dial Indicator",
  "Bore Gauge",
  "Height Gauge",
  "Depth Gauge",
  "Dial Bore Gauge",
  "Torque Wrench",
  "Pressure Gauge",
  "Weighing Scale",
  "Thread Plug / Ring Gauge",
  "Slip Gauge / Gauge Block",
  "Thermometer",
  "Multimeter",
  "Other",
];

function InstrumentForm({ item }: { item?: Row }) {
  return <form action={saveInstrument} className="form-stack">
    {item?.id && <Hidden name="id" value={String(item.id)} />}
    <div className="form-grid">
      {item
        ? <Field label="Instrument ID *" name="code" required readOnly defaultValue={item.code} />
        : <Field label="Instrument ID *" name="code" readOnly defaultValue="Auto-generated ID (BIC-MI-0001)" />}
      <Field label="Instrument Name *" name="name" required defaultValue={item?.name} placeholder="Outside Micrometer 0–25 mm" />
      <ChoiceField label="Instrument Type *" name="instrument_type" required defaultValue={item?.instrument_type ? String(item.instrument_type) : ""} choices={[{ value: "", label: "Select type…" }, ...INSTRUMENT_TYPES.map((t) => ({ value: t, label: t }))]} />
      <Field label="Make / Manufacturer" name="make" defaultValue={item?.make} placeholder="Brand / maker" />
      <Field label="Serial Number" name="serial_number" defaultValue={item?.serial_number} placeholder="Manufacturer serial no." />
      <Field label="Range / Capacity" name="measurement_range" defaultValue={item?.measurement_range} placeholder="e.g. 0–25 mm" />
      <Field label="Resolution / Least Count" name="resolution" defaultValue={item?.resolution} placeholder="e.g. 0.01 mm" />
      <Field label="Department / Location" name="location" defaultValue={item?.location} placeholder="QC lab / VMC-01" />
      <Field label="Responsible Person" name="owner" defaultValue={item?.owner} placeholder="Instrument custodian" />
      <Field label="Calibration Interval (months)" name="interval_months" type="number" min="1" max="120" required defaultValue={item?.interval_months ?? 12} />
      <Field label="Calibration Agency / Lab" name="agency" defaultValue={item?.agency} placeholder="Calibration provider" />
      <Field label="Certificate Number" name="certificate" defaultValue={item?.certificate} placeholder="Certificate reference" />
      <Field label="Instrument Status" name="condition" options={["In Use","Out of Service","Under Repair","Scrapped"]} defaultValue={item?.condition ?? "In Use"} />
      <Field label="Remarks / Acceptance Criteria" name="remarks" type="textarea" className="full-span" defaultValue={item?.remarks} placeholder="Accuracy, tolerance, special handling, certificate file location, etc." />
    </div>
    <div className="form-actions"><button className="button" type="reset">Clear</button><button className="button primary" type="submit">Save Instrument</button></div>
  </form>;
}

export default async function CalibrationPage({ searchParams }: { searchParams: Promise<{error?:string;saved?:string;edit?:string;calibrate?:string}> }) {
  const params=await searchParams;
  const supabase=await createClient();
  const [{data:instruments,error:instrumentError},{data:records,error:recordError},{data:canDeactivate}]=await Promise.all([
    supabase.from("instruments").select("*").eq("company_id",BALVI_COMPANY_ID).order("code").limit(2000),
    supabase.from("calibration_records").select("*").eq("company_id",BALVI_COMPANY_ID).order("calibration_date",{ascending:false}).limit(2000),
    supabase.rpc("balvi_has_permission" as never,{p_company_id:BALVI_COMPANY_ID,p_permission_key:"instruments.delete"} as never),
  ]);
  const list=(instruments??[]) as Row[]; const history=(records??[]) as Row[];
  const choices=list.filter(i=>i.active===true).map(i=>({value:String(i.id),label:`${i.code} · ${i.name}`}));
  const dueLimit=new Date(`${today}T00:00:00`);dueLimit.setDate(dueLimit.getDate()+30);
  const dueSoon=list.filter(i=>i.due_date && new Date(`${i.due_date}T00:00:00`)>=new Date(`${today}T00:00:00`) && new Date(`${i.due_date}T00:00:00`)<=dueLimit);
  const overdue=list.filter(i=>i.due_date && String(i.due_date)<today);
  return <>
    <PageHeader eyebrow="QUALITY & METROLOGY" title="Calibration & Measuring Instruments" description="Track instrument identification, calibration certificates, due dates and history" actions={<><CsvDownload filename="BIC_Calibration_Register.csv" rows={list as unknown as Record<string,unknown>[]}/><CsvDownload filename="BIC_Calibration_History.csv" rows={history as unknown as Record<string,unknown>[]}/><PrintButton/></>} />
    {params.error&&<ErrorNotice error={params.error}/ >}{params.saved&&<div className="notice info">Calibration data saved. Due dates are recalculated from the instrument interval.</div>}
    {(instrumentError||recordError)&&<Notice kind="warn">Some calibration data could not be loaded: {(instrumentError??recordError)?.message}. Check migrations and read permissions.</Notice>}
    <div className="kpi-row section-gap"><Metric label="Active instruments" value={list.filter(i=>i.active===true).length}/><Metric label="Overdue" value={overdue.length} tone={overdue.length?"bad":"good"}/><Metric label="Due in 30 days" value={dueSoon.length} tone={dueSoon.length?"warn":"good"}/><Metric label="History records" value={history.length}/></div>
    <div className="section-gap">
      <Panel title="Register / Edit Instrument" description="Maintain the equipment master and calibration interval."><InstrumentForm/></Panel>
      <div id="record-calibration">
        <Panel title="Record Calibration Event" description="The next due date is calculated from the calibration date plus the instrument interval.">
          {choices.length?<form action={saveCalibration} className="form-stack"><div className="form-grid">
            <ChoiceField label="Instrument" name="instrument_id" choices={choices} defaultValue={params.calibrate ?? choices[0]?.value} required/>
            <Field label="Calibration date" name="calibration_date" type="date" defaultValue={today} required/>
            <Field label="Result" name="result" options={["Pass","Fail","Limited use","Under repair"]} required/>
            <Field label="Agency" name="agency"/>
            <Field label="Certificate reference" name="certificate"/>
            <Field label="Remarks" name="remarks"/>
          </div><div className="form-actions"><button className="button primary" type="submit">Save Calibration Record</button></div></form>:<Notice kind="warn">Register an instrument before adding its calibration.</Notice>}
        </Panel>
      </div>
      <Panel title="Instrument Register & Due Alerts" description="Expired and upcoming due dates are highlighted automatically" actions={<PrintButton label="Print Register" />}>
        <DataTable
          searchPlaceholder="Search ID, name, serial, location…"
          filters={[
            { key: "status", label: "All calibration statuses" },
            { key: "instrument_type", label: "All instrument types" },
          ]}
          rows={list.map(i => ({
            ...i,
            status: i.active !== true
              ? "Inactive"
              : !i.due_date
                ? "No record"
                : String(i.due_date) < today
                  ? "Overdue"
                  : String(i.due_date) <= dueLimit.toISOString().slice(0, 10)
                    ? "Due soon"
                    : "Current",
          }))}
          columns={[
            { key: "code", label: "Instrument ID", render: r => <b>{String(r.code ?? "")}</b> },
            {
              key: "name",
              label: "Instrument / Type",
              render: r => (
                <>
                  <div>{String(r.name ?? "")}</div>
                  <div className="small-text">{String(r.instrument_type || "—")}</div>
                </>
              ),
            },
            {
              key: "make",
              label: "Make / Serial No.",
              render: r => (
                <>
                  <div>{String(r.make || "—")}</div>
                  <div className="small-text">{String(r.serial_number || "—")}</div>
                </>
              ),
            },
            {
              key: "measurement_range",
              label: "Range / Resolution",
              render: r => (
                <>
                  <div>{String(r.measurement_range || "—")}</div>
                  <div className="small-text">{String(r.resolution || "—")}</div>
                </>
              ),
            },
            {
              key: "location",
              label: "Location / Custodian",
              render: r => (
                <>
                  <div>{String(r.location || "—")}</div>
                  {r.owner ? <div className="small-text">{String(r.owner)}</div> : null}
                </>
              ),
            },
            { key: "last_calibration_date", label: "Last Calibration", render: r => String(r.last_calibration_date || "—") },
            { key: "due_date", label: "Next Due", render: r => <b>{String(r.due_date || "—")}</b> },
            { key: "certificate", label: "Certificate", render: r => String(r.certificate || "—") },
            {
              key: "status",
              label: "Status",
              render: r => (
                <span className={`tag ${r.status === "Overdue" ? "bad" : r.status === "Due soon" || r.status === "Inactive" ? "warn" : r.status === "Current" ? "good" : ""}`}>
                  {String(r.status)}
                </span>
              ),
            },
            {
              key: "actions",
              label: "Actions",
              render: r => (
                <InstrumentActionsMenu
                  id={String(r.id)}
                  code={String(r.code ?? "")}
                  name={String(r.name ?? "")}
                  instrumentType={String(r.instrument_type ?? "")}
                  make={String(r.make ?? "")}
                  serialNumber={String(r.serial_number ?? "")}
                  range={String(r.measurement_range ?? "")}
                  resolution={String(r.resolution ?? "")}
                  location={String(r.location ?? "")}
                  lastCalibrationDate={String(r.last_calibration_date ?? "")}
                  dueDate={String(r.due_date ?? "")}
                  certificate={String(r.certificate ?? "")}
                  agency={String(r.agency ?? "")}
                  status={String(r.status ?? "")}
                  active={r.active === true}
                  canDeactivate={Boolean(canDeactivate)}
                />
              ),
            },
          ]}
          empty="No instruments registered."
        />
      </Panel>
      <Panel title="Edit instrument details" description="Expand an instrument to update its master data."><div className="notice-list">{list.map(i=><details key={String(i.id)} id={`edit-instrument-${i.id}`} open={params.edit===String(i.id)} className="panel" style={{margin:0,padding:"12px 14px",boxShadow:"none"}}><summary style={{cursor:"pointer",fontWeight:700,fontSize:12}}>{i.code} · {i.name}{i.active===true?"":" · Inactive"}</summary><div className="divider"/><InstrumentForm item={i}/>{canDeactivate&&<form action={setMasterActive} className="button-row section-gap"><Hidden name="entity" value="instruments"/><Hidden name="text_id" value={String(i.id)}/><Hidden name="active" value={i.active===true?"false":"true"}/><button className="button small" type="submit">{i.active===true?"Deactivate instrument":"Reactivate instrument"}</button></form>}</details>)}</div></Panel>
      <Panel title="Calibration History" description="Latest 2,000 records visible to your role." actions={<><CsvDownload filename="BIC_Calibration_History.csv" rows={history as unknown as Record<string,unknown>[]}/><PrintButton label="Print History"/></>}><DataTable searchPlaceholder="Search calibration, certificate, agency…" rows={history.map(h=>{const inst=list.find(i=>String(i.id)===String(h.instrument_id));return {...h,instrument_label:inst?`${inst.code} · ${inst.name}`:String(h.instrument_id)};})} columns={[
        {key:"calibration_date",label:"Date"},{key:"instrument_label",label:"Instrument",render:r=><b>{String(r.instrument_label)}</b>},{key:"result",label:"Result"},{key:"due_date",label:"Next due"},{key:"agency",label:"Agency"},{key:"certificate",label:"Certificate"},
      ]} empty="No calibration records have been saved."/></Panel>
    </div>
  </>;
}

