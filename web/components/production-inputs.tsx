"use client";

import { useState } from "react";

export function RawConsumptionEditor({ materials }: { materials: { id: string; label: string; unit: string }[] }) {
  const [rows,setRows]=useState([{material_id:materials[0]?.id??"",quantity:""}]);
  const valid=rows.filter(r=>r.material_id&&Number(r.quantity)>0).map(r=>({material_id:r.material_id,quantity:Number(r.quantity)}));
  return <div className="field full-span"><label>Actual raw material consumption (optional)</label>
    <input type="hidden" name="consumption" value={JSON.stringify(valid)}/>
    <div className="notice-list">{rows.map((row,index)=><div key={index} className="form-grid" style={{alignItems:"end",marginBottom:8}}>
      <div className="field"><label htmlFor={`raw-${index}`}>Material</label><select id={`raw-${index}`} value={row.material_id} onChange={e=>setRows(r=>r.map((x,i)=>i===index?{...x,material_id:e.target.value}:x))}>
        <option value="">Select material</option>{materials.map(m=><option key={m.id} value={m.id}>{m.label}</option>)}
      </select></div>
      <div className="field"><label htmlFor={`rawq-${index}`}>Quantity</label><input id={`rawq-${index}`} type="number" min="0" step="0.000001" value={row.quantity} onChange={e=>setRows(r=>r.map((x,i)=>i===index?{...x,quantity:e.target.value}:x))}/></div>
      <button className="button small" type="button" aria-label="Remove material" onClick={()=>setRows(r=>r.filter((_,i)=>i!==index))}>Remove</button>
    </div>)}</div>
    <button className="button small" type="button" style={{marginTop:9}} onClick={()=>setRows(r=>[...r,{material_id:materials[0]?.id??"",quantity:""}])}>+ Add consumed material</button>
    {!materials.length&&<p className="small-text">No raw materials are registered. Add them in Materials & Stock to record consumption.</p>}
  </div>;
}

export function QuantityCalculator() {
  const [produced,setProduced]=useState("");const [rejected,setRejected]=useState("");
  const accepted=Math.max(0,(Number(produced)||0)-(Number(rejected)||0));
  return <>
    <div className="field"><label htmlFor="quantity_produced">Produced quantity</label><input id="quantity_produced" name="quantity_produced" type="number" min="0.000001" step="0.000001" required value={produced} onChange={e=>setProduced(e.target.value)}/></div>
    <div className="field"><label htmlFor="rejected_quantity">Rejected quantity</label><input id="rejected_quantity" name="rejected_quantity" type="number" min="0" step="0.000001" required value={rejected} onChange={e=>setRejected(e.target.value)}/></div>
    <div className="field"><label>Accepted quantity (calculated)</label><div className="kpi" style={{padding:"8px 10px"}}><strong style={{fontSize:16}}>{new Intl.NumberFormat("en-IN",{maximumFractionDigits:3}).format(accepted)}</strong></div></div>
  </>;
}
