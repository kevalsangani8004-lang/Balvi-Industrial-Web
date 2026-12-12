"use client";

import { deleteFinishedProduct } from "@/app/erp/actions";

export function DeleteFinishedProduct({productId,name,disabled=false}:{productId:string;name:string;disabled?:boolean}) {
  return (
    <form action={deleteFinishedProduct} className="button-row">
      <input type="hidden" name="product_id" value={productId}/>
      <button
        type="submit"
        className="button small danger"
        disabled={disabled}
        onClick={(event)=>{if(!window.confirm(`Permanently delete finished product ${name}? This cannot be undone.`)) event.preventDefault();}}
      >
        Delete
      </button>
    </form>
  );
}
