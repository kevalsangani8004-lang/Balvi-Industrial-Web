import { createClient } from "@/lib/supabase/server";
import { BALVI_COMPANY_ID } from "@/lib/company";
import { DataTable, ErrorNotice, Field, Hidden, PageHeader, Panel } from "@/components/ui";
import { saveFinishedProduct, setMasterActive } from "@/app/erp/actions";
import { FinishedTabs } from "@/components/finished-tabs";

type Row=Record<string,string|number|boolean|null|undefined>;

function ProductForm({item}:{item?:Row}) {
  return <form action={saveFinishedProduct} className="form-stack">
    {item?.id&&<Hidden name="id" value={String(item.id)}/>}
    <div className="form-grid">
      {item?<Field label="Product code" name="code" required readOnly defaultValue={item.code}/>:<Field label="Finished Product ID" name="code" readOnly defaultValue="Assigned on save"/>}
      <Field label="Product name" name="name" required defaultValue={item?.name}/>
      <Field label="Category" name="category" defaultValue={item?.category}/>
      <Field label="Drawing / Part Number" name="part_no" defaultValue={item?.part_no}/>
      <Field label="Revision" name="revision" defaultValue={item?.revision}/>
      <Field label="Material / Grade" name="material_grade" defaultValue={item?.material_grade}/>
      <Field label="Dimensions and Specifications" name="dimensions" defaultValue={item?.dimensions}/>
      <Field label="Unit" name="unit" required defaultValue={item?.unit??"PCS"} options={["PCS","KG","M","SET","LTR","BOX","PAIR","Other"]}/>
      <Field label="Standard Weight per Piece" name="weight_per_piece" type="number" min="0" step="0.000001" defaultValue={item?.weight_per_piece}/>
      <Field label="Minimum Stock Level" name="min_stock" type="number" min="0" step="0.000001" defaultValue={item?.min_stock??0}/>
      <Field label="Storage Location / Rack" name="location" defaultValue={item?.location}/>
      <Field label="Product Ownership" name="ownership" options={["Company","Customer"]} defaultValue={item?.ownership??"Company Owned"}/>
      <Field label="Owner / Customer" name="owner_party" defaultValue={item?.owner_party}/>
      <Field label="Status" name="status" options={["Active","Inactive"]} defaultValue={item?.active===false?"Inactive":"Active"}/>
      <Field label="Remarks" name="remarks" defaultValue={item?.remarks}/>
      <Field label="Product Description" name="description" defaultValue={item?.description}/>
    </div>
    <div className="button-row" style={{justifyContent:"flex-end"}}><button className="button" type="reset">Clear Form</button><button className="button primary" type="submit">Save Finished Product</button></div>
  </form>;
}

export default async function FinishedGoodsPage({searchParams}:{searchParams:Promise<{error?:string;saved?:string}>}){
  const params=await searchParams;
  const supabase=await createClient();
  const [{data:products,error},{data:canDeactivate}] = await Promise.all([
    supabase.from("finished_products").select("*").eq("company_id",BALVI_COMPANY_ID).order("code").limit(2000),
    supabase.rpc("balvi_has_permission" as never,{p_company_id:BALVI_COMPANY_ID,p_permission_key:"finished.delete"} as never),
  ]);
  const rows=(products??[]) as Row[];
  return <>
    <PageHeader eyebrow="PRODUCT CONTROL" title="Finished Product Management" description="Production, finished stock, dispatch and transaction history."/>
    {params.error&&<ErrorNotice error={params.error}/>}
    {params.saved&&<div className="notice info">Finished product saved.</div>}
    {error&&<div className="notice warn">Finished products could not be loaded: {error.message}</div>}
    <FinishedTabs/>
    <Panel title="Finished Product Master" description="Create and edit the finished product master.">
      <ProductForm/>
    </Panel>
    <Panel title="Finished Product Search" description="Search and edit existing products.">
      <DataTable rows={rows} columns={[
        {key:"code",label:"Finished ID"},
        {key:"name",label:"Product name"},
        {key:"category",label:"Category"},
        {key:"part_no",label:"Drawing / Part"},
        {key:"revision",label:"Revision"},
        {key:"material_grade",label:"Material / Grade"},
        {key:"unit",label:"Unit"},
        {key:"location",label:"Location"},
        {key:"active",label:"Status",render:r=>r.active?<span className="tag good">Active</span>:<span className="tag warn">Inactive</span>},
      ]} empty="No finished products found."/>
      <div className="notice-list section-gap">{rows.map((product)=><details key={String(product.id)} className="panel" style={{margin:0,padding:"12px 14px",boxShadow:"none"}}><summary style={{cursor:"pointer",fontWeight:700,fontSize:12}}>{product.code} · {product.name}</summary><div className="divider"/><ProductForm item={product}/>{canDeactivate&&<form action={setMasterActive} className="button-row section-gap"><Hidden name="entity" value="finished_products"/><Hidden name="numeric_id" value={String(product.id)}/><Hidden name="active" value={product.active===true?"false":"true"}/><button className="button small" type="submit">{product.active===true?"Deactivate":"Activate"}</button></form>}</details>)}</div>
    </Panel>
  </>;
}
