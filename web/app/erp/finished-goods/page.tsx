import { createClient } from "@/lib/supabase/server";
import { BALVI_COMPANY_ID } from "@/lib/company";
import { DataTable, ErrorNotice, Field, Hidden, PageHeader, Panel } from "@/components/ui";
import { saveFinishedProduct, setMasterActive } from "@/app/erp/actions";
import { FinishedTabs } from "@/components/finished-tabs";
import { CsvDownload } from "@/components/csv-download";
import { PrintButton } from "@/components/print-export";
import { DeleteFinishedProduct } from "@/components/delete-finished-product";

type Row=Record<string,string|number|boolean|null|undefined>;

function ProductForm({item}:{item?:Row}) {
  return <form id={item?`edit-product-form-${item.id}`:"finished-product-form"} action={saveFinishedProduct} className="form-stack">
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

export default async function FinishedGoodsPage({searchParams}:{searchParams:Promise<{error?:string;saved?:string;edit?:string}>}) {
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
    <div className="product-master-actions"><button className="button" type="reset" form="finished-product-form">Clear Form</button><button className="button primary" type="submit" form="finished-product-form">Save Finished Product</button></div>
    <Panel title="Finished Product Master" description="Create a finished product.">
      <ProductForm/>
    </Panel>
    <Panel title="Product register" description="Search by product ID, name, category or part number.">
      <div className="product-master-toolbar">
        <input type="search" name="product_search" placeholder="Search product, ID, category, part..." form="product-master-search"/>
        <select name="status" form="product-master-search" defaultValue="all"><option value="all">Active and inactive</option><option value="active">Active</option><option value="inactive">Inactive</option></select>
        <CsvDownload filename="BIC_Finished_Product_Master.csv" rows={rows as unknown as Record<string,unknown>[]}/>
        <PrintButton label="Print / PDF"/>
      </div>
      <form id="product-master-search" method="get" className="hidden"/>
      <DataTable rows={rows} columns={[
        {key:"code",label:"ID / Product",render:r=><><b>{String(r.code)}</b><div className="small-text">{String(r.name??"")}</div></>},
        {key:"category",label:"Category / Part",render:r=><><span>{String(r.category||"—")}</span><div className="small-text">{String(r.part_no||"—")}</div></>},
        {key:"dimensions",label:"Grades / Specifications",render:r=><><span>{String(r.material_grade||"—")}</span><div className="small-text">{String(r.dimensions||"—")}</div></>},
        {key:"unit",label:"Unit"},
        {key:"ownership",label:"Ownership",render:r=><span>{r.ownership==="Customer"?"Customer Owned":"Company Owned"}</span>},
        {key:"min_stock",label:"Minimum Stock",render:r=><span>{String(r.min_stock??0)}</span>},
        {key:"location",label:"Location",render:r=><span>{String(r.location||"—")}</span>},
        {key:"active",label:"Status",render:r=>r.active?<span className="tag good">Active</span>:<span className="tag warn">Inactive</span>},
        {key:"actions",label:"Actions",render:r=><div className="button-row"><a className="button small" href={`?edit=${String(r.id)}#edit-product-${r.id}`}>Edit</a>{canDeactivate&&<form action={setMasterActive} className="button-row"><Hidden name="entity" value="finished_products"/><Hidden name="numeric_id" value={String(r.id)}/><Hidden name="active" value={r.active===true?"false":"true"}/><button className="button small" type="submit">{r.active===true?"Deactivate":"Activate"}</button></form>}<DeleteFinishedProduct productId={String(r.id)} name={String(r.name||r.code||"this product")} disabled={!canDeactivate}/></div>},
      ]} empty="No finished products found."/>
      {params.edit&&rows.filter((product)=>String(product.id)===params.edit).map((product)=><div id={`edit-product-${product.id}`} className="product-edit-panel" key={String(product.id)}><div className="panel"><h2>Edit {String(product.name)}</h2><ProductForm item={product}/></div></div>)}
    </Panel>
  </>;
}
