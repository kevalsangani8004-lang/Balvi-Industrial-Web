"use client";

import { setMasterActive } from "@/app/erp/actions";

export function DeleteFinishedProduct({productId,name,disabled=false}:{productId:string;name:string;disabled?:boolean}) {
  return (
    <form action={setMasterActive} className="button-row">
      <input type="hidden" name="entity" value="finished_products"/>
      <input type="hidden" name="numeric_id" value={productId}/>
      <input type="hidden" name="active" value="false"/>
      <button
        type="submit"
        className="button small danger"
        disabled={disabled}
        onClick={(event)=>{if(!window.confirm(`Deactivate finished product ${name}? It will remain in history and cannot be selected for new transactions.`)) event.preventDefault();}}
      >
        Delete
      </button>
    </form>
  );
}
