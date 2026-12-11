YªçŠx-®éÜj×¢ëiºÚ+Š§j[h‘éÜ¢éí÷¢Ö¥¢ëiºÙbë5"use client";

import { useState } from "react";

export function RawConsumptionEditor({ materials }: { materials: { id: string; label: string; unit: string }[] }) {
  const [rows,setRows]=useState([{material_id:materials[0]?.id??"",quantity:""}]);
  const valid=rows.filter(r=>r.material_id&&Number(r.quantity)>0).map(r=>({material_id:r.material_id,quantity:Number(r.quantitëÏ-¢G§²ÚîÆ­yÔype="number" min="0" step="0.000001" required value={rejected} onChange={e=>setRejected(e.target.value)}/></div>
    <div className="field"><label>Accepted quantity (calculated)</label><div className="kpi" style={{padding:"8px 10px"}}><strong style={{fontSize:16}}>{new Intl.NumberFormat("en-IN",{maximumFractionDigits:3}).format(accepted)}</strong></div></div>
  </>;
}
