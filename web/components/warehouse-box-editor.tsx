"use client";

import { useState } from "react";
import { saveWarehouseBox } from "@/app/erp/actions";

type Product = { id: number; code: string; name: string; unit: string };
type Line = { product_id: string; product_name: string; quantity: number; unit: string };
type Box = { id: string; name: string; location: string; items: Line[] };

export function WarehouseBoxEditor({ products, box }: { products: Product[]; box?: Box }) {
  const [name,setName]=useState(box?.name??"");
  const [location,setLocation]=useState(box?.location??"");
  const [lines,setLines]=useState<Line[]>(box?.items??[]);

  function addLine() {
    setLines((current)=>[...current,{product_id:"",product_name:"",quantity:1,unit:"PCS"}]);
  }

  function selectProduct(index:number,productId:string) {
    setLines((current)=>current.map((line,i)=>{
      if(i!==index) return line;
      const product=products.find((p)=>String(p.id)===productId);
      return product?{...line,product_id:productId,product_name:product.name,unit:product.unit}:line;
    }));
  }

  function update(index:number,changes:Partial<Line>) {
    setLines((current)=>current.map((line,i)=>i===index?{...line,...changes}:line));
  }

  return (
    <form action={saveWarehouseBox} className="form-stack">
      <input type="hidden" name="box_id" value={box?.id??""}/>
      <input type="hidden" name="items" value={JSON.stringify(lines.filter((line)=>line.product_name.trim()&&Number(line.quantity)>0))}/>
      <div className="form-grid">
        <label className="field"><span>Box name</span><input name="name" required value={name} onChange={(event)=>setName(event.target.value)} placeholder="Example: Dispatch Box A"/></label>
        <label className="field"><span>Location</span><input name="location" value={location} onChange={(event)=>setLocation(event.target.value)} placeholder="Rack, shelf or area"/></label>
      </div>
      <div className="box-lines">
        {lines.map((line,index)=><div className="box-line" key={index}>
          <label className="field"><span>Finished product</span><select value={line.product_id} onChange={(event)=>selectProduct(index,event.target.value)}>
            <option value="">Choose product</option>{products.map((product)=><option value={String(product.id)} key={product.id}>{product.code} · {product.name}</option>)}
          </select></label>
          <label className="field"><span>Product name</span><input value={line.product_name} onChange={(event)=>update(index,{product_name:event.target.value})}/></label>
          <label className="field"><span>Quantity</span><input type="number" min="0.000001" step="0.000001" value={line.quantity} onChange={(event)=>update(index,{quantity:Number(event.target.value)})}/></label>
          <label className="field"><span>Unit</span><input value={line.unit} onChange={(event)=>update(index,{unit:event.target.value})}/></label>
          <button type="button" className="button danger small" onClick={()=>setLines((current)=>current.filter((_,i)=>i!==index))}>Remove</button>
        </div>)}
      </div>
      <div className="button-row"><button type="button" className="button" onClick={addLine}>+ Add product</button><button type="submit" className="button primary">{box?"Save box":"Create QR box"}</button></div>
    </form>
  );
}
