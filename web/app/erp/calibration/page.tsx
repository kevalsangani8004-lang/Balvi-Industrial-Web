import { createClient } from "@/lib/supabase/server";
import { BALVI_COMPANY_ID } from "@/lib/company";
import { ChoiceField, DataTable, ErrorNotice, Field, Hidden, Metric, Notice, PageHeader, Panel } from "@/components/ui";
import { saveCalibration, saveInstrument, setMasterActive } from "@/app/erp/actions";
import { CsvDownload } from "@/components/csv-download";
import { PrintButton } from "@/components/print-export";

type Row = Record<string,string|number|boolean|null|undefined>;
const today = new Date().toISOString().slice(0,10);

function InstrumentForm({ item }: { item?: Row }) {
  return <form action={saveInstrument} className="form-stack">
    {item?.id && <Hidden name="id" value={String(item.id)} />}
    <div className="form-grid">
      <Field label="Instrument code" name="code" required defaultValue={item?.code} />
      <Field label="Instrument name" name="name" required defaultValue={item?.name} />
      <Field label="Type" name="instrument_type" defaultValue={item?.instrument_type} />
      <Field label="Make / manufacturer" name="make" defaultValue={item?.make} />
      <Field label="Serial number" name="serial_number" defaultValue={item?.serial_number} />
      <Field label="Measurement range" name="measurement_range" defaultValue={item?.measurement_range} />
      <Field label="Resolution" name="resolution" defaultValue={item?.resolution} />
      <Field label="Calibration interval (months)" name="interval_months" type="number" min="1" max="120" required defaultValue={item?.interval_months ?? 12} />
      <Field label="Location" name="location" defaultValue={item?.location} />
      <Field label="Responsible person / owner" name="owner" defaultValue={item?.owner} />
      <Field label="Calibration agency" name="agency" defaultValue={item?.agency} />
      <Field label="Certificate reference" name="certificate" defaultValue={item?.certificate} />
      <Field label="Condition" name="condition" defaultValue={item?.condition} />
      <Field label="Remarks / acceptance criteria" name="remarks" type="textarea" className="full-span" defaultValue={item?.remarks} />
    </div>
    <div className="form-actions"><button className="button" type="reset">Clear Form</button><button className="button primary" type="submit">Save Instrument</button></div>
  </form>;
}

export default async function CalibrationPage({ searchParams }: { searchParams: Promise<{error?:string;saved?:string}> }) {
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
    <div className="calibration-workspace section-gap"><div>
      <Panel title="Register / Edit Instrument" description="Maintain the equipment master and calibration interval."><InstrumentForm/></Panel>
      <Panel title="Record Calibration Event" description="The next due date is calculated from the calibration date plus the instrument interval.">
        {choices.length?<form action={saveCalibration} className="form-stack"><div className="form-grid">
          <ChoiceField label="Instrument" name="instrument_id" choices={choices} required/>
          <Field label="Calibration date" name="calibration_date" type="date" defaultValue={today} required/>
          <Field label="Result" name="result" options={["Pass","Fail","Limited use","Under repair"]} required/>
          <Field label="Agency" name="agency"/>
          <Field label="Certificate reference" name="certificate"/>
          <Field label="Remarks" name="remarks"/>
        </div><button className="button primary" type="submit">Save calibration record</button></form>:<Notice kind="warn">Register an instrument before adding its calibration.</Notice>}
      </Panel>
    </div><div>
      <Panel title="Instrument status" description="Due status uses the latest calibration record for each instrument."><DataTable searchPlaceholder="Search instrument, serial, location…" rows={list.map(i=>({...i,status:!i.due_date?"No record":String(i.due_date)<today?"Overdue":String(i.due_date)<=dueLimit.toISOString().slice(0,10)?"Due soon":"Current"}))} columns={[
        {key:"code",label:"Code"},{key:"name",label:"Instrument"},{key:"serial_number",label:"Serial"},{key:"last_calibration_date",label:"Last calibrated"},{key:"due_date",label:"Next due"},
        {key:"status",label:"Status",render:r=>r.active!==true?<span className="tag warn">Inactive</span>:<span className={`tag ${r.status==="Overdue"?"bad":r.status==="Due soon"?"warn":r.status==="Current"?"good":""}`}>{String(r.status)}</span>},
      ]} empty="No instruments registered."/></Panel>
      <Panel title="Edit instrument details" description="Expand an instrument to update its master data."><div className="notice-list">{list.map(i=><details key={String(i.id)} className="panel" style={{margin:0,padding:"12px 14px",boxShadow:"none"}}><summary style={{cursor:"pointer",fontWeight:700,fontSize:12}}>{i.code} · {i.name}{i.active===true?"":" · Inactive"}</summary><div className="divider"/><InstrumentForm item={i}/>{canDeactivate&&<form action={setMasterActive} className="button-row section-gap"><Hidden name="entity" value="instruments"/><Hidden name="text_id" value={String(i.id)}/><Hidden name="active" value={i.active===true?"false":"true"}/><button className="button small" type="submit">{i.active===true?"Deactivate instrument":"Reactivate instrument"}</button></form>}</details>)}</div></Panel>
      <Panel title="Calibration history" description="Latest 2,000 records visible to your role."><DataTable searchPlaceholder="Search calibration, certificate, agency…" rows={history} columns={[
        {key:"calibration_date",label:"Date"},{key:"instrument_id",label:"Instrument ID"},{key:"result",label:"Result"},{key:"due_date",label:"Next due"},{key:"agency",label:"Agency"},{key:"certificate",label:"Certificate"},
      ]} empty="No calibration records have been saved."/></Panel>
    </div></div>
  </>;
}

