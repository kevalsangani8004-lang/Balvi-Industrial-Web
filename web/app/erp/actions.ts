"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { BALVI_COMPANY_ID } from "@/lib/company";
import { nextRawMaterialBatchId } from "@/lib/domain";

function text(form: FormData, key: string, fallback = "") { return String(form.get(key) ?? fallback).trim(); }
function number(form: FormData, key: string, fallback = 0) { const n = Number(form.get(key) ?? fallback); return Number.isFinite(n) ? n : fallback; }
function nullableId(form: FormData, key: string) { return text(form, key) || null; }
function today() { return new Date().toISOString().slice(0, 10); }

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/sign-in");
}

async function finish(path: string, rpc: string, args: Record<string, unknown>) {
  const section = rpc === "balvi_post_material_transaction" ? "#transactions" : rpc === "balvi_reverse_material_transaction" ? "#ledger" : "";
  const supabase = await createClient();
  const { error } = await supabase.rpc(rpc as never, args as never);
  if (error) redirect(`${path}?error=${encodeURIComponent(error.message)}${section}`);
  revalidatePath(path);
  revalidatePath("/erp");
  redirect(`${path}?saved=1${section}`);
}

export async function saveMaterial(form: FormData) {
  const id = nullableId(form, "id");
  let materialCode = text(form, "code");
  if (!id) {
    const supabase = await createClient();
    const { data } = await supabase
      .from("materials")
      .select("code")
      .eq("company_id", BALVI_COMPANY_ID);
    materialCode = nextRawMaterialBatchId(
      today(),
      (data ?? []).map((row) => String(row.code ?? "")),
    );
  }
  const weightQty = number(form, "weight_qty");
  const pcsQty = number(form, "pcs_qty");
  const openingQty = form.has("opening_quantity")
    ? number(form, "opening_quantity")
    : (weightQty > 0 ? weightQty : pcsQty);
  return finish("/erp/materials", "balvi_save_material", {
    p_company_id: BALVI_COMPANY_ID, p_id: id, p_code: materialCode, p_name: text(form,"name"),
    p_material_type: text(form,"material_type"), p_grade: text(form,"grade"), p_shape: text(form,"shape"), p_diameter: text(form,"diameter"),
    p_thickness: text(form,"thickness"), p_width: text(form,"width"), p_length: text(form,"length"), p_dimensions: text(form,"dimensions"),
    p_unit: text(form,"unit"), p_opening_quantity: openingQty, p_minimum_quantity: number(form,"minimum_quantity"),
    p_ownership: text(form,"ownership","Company"), p_owner_party: text(form,"owner_party"), p_location: text(form,"location"), p_notes: text(form,"notes"),
    p_date_of_receipt: text(form,"date_of_receipt") || null,
    p_party_name: text(form,"party_name"),
    p_party_bill_no: text(form,"party_bill_no"),
    p_party_bill_date: text(form,"party_bill_date") || null,
    p_vehicle_no: text(form,"vehicle_no"),
    p_weight_qty: weightQty,
    p_weight_unit: text(form,"weight_unit","kg"),
    p_pcs_qty: pcsQty,
    p_party_batch_no: text(form,"party_batch_no"),
    p_heat_no: text(form,"heat_no"),
    p_po_no: text(form,"po_no"),
    p_po_date: text(form,"po_date") || null,
    p_item_to_be_produced: text(form,"item_to_be_produced"),
    p_expected_qty_to_produce: number(form,"expected_qty_to_produce"),
    p_production_location: text(form,"production_location"),
  });
}

export async function postMaterialMovement(form: FormData) {
  return finish("/erp/materials", "balvi_post_material_transaction", {
    p_company_id: BALVI_COMPANY_ID, p_idempotency_key: text(form,"idempotency_key"), p_material_id: text(form,"material_id"),
    p_transaction_date: text(form,"transaction_date",today()), p_movement: text(form,"movement"), p_quantity: number(form,"quantity"),
    p_party: text(form,"party"), p_reference: text(form,"reference"), p_location: text(form,"location"), p_remarks: text(form,"remarks"),
  });
}

export async function saveInstrument(form: FormData) {
  const id = nullableId(form, "id");
  let instrumentCode = text(form, "code");
  if (!id) {
    const supabase = await createClient();
    const { data } = await supabase
      .from("instruments")
      .select("code")
      .eq("company_id", BALVI_COMPANY_ID);
    let nextCode = 1;
    for (const row of data ?? []) {
      const match = /^BIC-MI-(\d+)$/i.exec(String(row.code ?? ""));
      if (match) nextCode = Math.max(nextCode, Number(match[1]) + 1);
    }
    instrumentCode = `BIC-MI-${String(nextCode).padStart(4, "0")}`;
  }
  return finish("/erp/calibration", "balvi_save_instrument", {
    p_company_id: BALVI_COMPANY_ID, p_id: id, p_code: instrumentCode, p_name: text(form,"name"),
    p_instrument_type: text(form,"instrument_type"), p_make: text(form,"make"), p_serial_number: text(form,"serial_number"),
    p_measurement_range: text(form,"measurement_range"), p_resolution: text(form,"resolution"), p_location: text(form,"location"),
    p_owner: text(form,"owner"), p_interval_months: number(form,"interval_months",12), p_agency: text(form,"agency"),
    p_certificate: text(form,"certificate"), p_condition: text(form,"condition"), p_remarks: text(form,"remarks"),
  });
}

export async function saveCalibration(form: FormData) {
  return finish("/erp/calibration", "balvi_save_calibration", {
    p_company_id: BALVI_COMPANY_ID, p_id: nullableId(form,"id"), p_instrument_id: text(form,"instrument_id"),
    p_calibration_date: text(form,"calibration_date",today()), p_result: text(form,"result"), p_agency: text(form,"agency"),
    p_certificate: text(form,"certificate"), p_remarks: text(form,"remarks"),
  });
}

export async function saveFinishedProduct(form: FormData) {
  let productCode: string | null = form.get("id") ? text(form,"code") : null;
  if (!form.get("id")) {
    const supabase = await createClient();
    const { data } = await supabase
      .from("finished_products")
      .select("code")
      .eq("company_id", BALVI_COMPANY_ID);
    let nextCode = 1;
    for (const row of data ?? []) {
      const match = /^BIC-FP-(\d+)$/i.exec(String(row.code ?? ""));
      if (match) nextCode = Math.max(nextCode, Number(match[1]) + 1);
    }
    productCode = `BIC-FP-${String(nextCode).padStart(4, "0")}`;
  }
  return finish("/erp/finished-goods", "balvi_save_finished_product", {
    p_company_id: BALVI_COMPANY_ID, p_id: form.get("id") ? number(form,"id") : null, p_code: productCode, p_name: text(form,"name"),
    p_description: text(form,"description"), p_category: text(form,"category"), p_part_no: text(form,"part_no"), p_revision: text(form,"revision"),
    p_material_grade: text(form,"material_grade"), p_dimensions: text(form,"dimensions"), p_unit: text(form,"unit"),
    p_weight_per_piece: form.get("weight_per_piece") ? number(form,"weight_per_piece") : null, p_min_stock: number(form,"min_stock"),
    p_location: text(form,"location"), p_ownership: text(form,"ownership","Company"), p_owner_party: text(form,"owner_party"), p_remarks: text(form,"remarks"),
  });
}

export async function saveWarehouseBox(form: FormData) {
  let items: unknown[] = [];
  try {
    items = JSON.parse(text(form,"items","[]"));
  } catch {
    redirect("/erp/warehouse?error=Invalid box contents");
  }
  return finish("/erp/warehouse","balvi_save_warehouse_box",{
    p_company_id:BALVI_COMPANY_ID,
    p_box_id:text(form,"box_id"),
    p_name:text(form,"name"),
    p_location:text(form,"location"),
    p_items:items,
  });
}

export async function setWarehouseBoxActive(form: FormData) {
  return finish("/erp/warehouse","balvi_set_warehouse_box_active",{
    p_company_id:BALVI_COMPANY_ID,
    p_box_id:text(form,"box_id"),
    p_active:text(form,"active")==="true",
  });
}

export async function postFinishedInward(form: FormData) {
  return finish("/erp/finished-goods", "balvi_post_finished_inward", {
    p_company_id: BALVI_COMPANY_ID, p_idempotency_key: text(form,"idempotency_key"), p_product_id: number(form,"product_id"),
    p_tx_date: text(form,"tx_date",today()), p_quantity: number(form,"quantity"), p_ownership: text(form,"ownership"),
    p_owner_party: text(form,"owner_party"), p_party: text(form,"party"), p_reference: text(form,"reference"),
    p_source: text(form,"source","Manual inward"), p_remarks: text(form,"remarks"),
  });
}

export async function postProduction(form: FormData) {
  let consumption: unknown = [];
  try { consumption = JSON.parse(text(form,"consumption","[]")); } catch { redirect("/erp/production?error=Invalid raw-material consumption list"); }
  const productId = number(form, "product_id");
  const produced = number(form, "quantity_produced");
  const rejected = number(form, "rejected_quantity");
  const accepted = Math.max(0, produced - rejected);
  const qrMode = text(form, "qr_box_mode");
  const qrBoxName = text(form, "qr_box_name");
  const qrBoxLocation = text(form, "qr_box_location");

  const supabase = await createClient();
  const { error } = await supabase.rpc("balvi_post_production" as never, {
    p_company_id: BALVI_COMPANY_ID, p_idempotency_key: text(form,"idempotency_key"), p_production_date: text(form,"production_date",today()),
    p_product_id: productId, p_quantity_produced: produced, p_planned_quantity: number(form,"planned_quantity"),
    p_rejected_quantity: rejected, p_ownership: text(form,"ownership"), p_owner_party: text(form,"owner_party"),
    p_order_ref: text(form,"order_ref"), p_customer: text(form,"customer"), p_department: text(form,"department"),
    p_machine: text(form,"machine"), p_operator: text(form,"operator"), p_remarks: text(form,"remarks"), p_consumption: consumption,
  } as never);
  if (error) redirect(`/erp/production?error=${encodeURIComponent(error.message)}`);

  let warning = "";
  if (qrMode && accepted > 0) {
    try {
      const { data: product } = await supabase
        .from("finished_products")
        .select("id,name,unit")
        .eq("company_id", BALVI_COMPANY_ID)
        .eq("id", productId)
        .single();
      const prodName = String(product?.name ?? `Product ${productId}`);
      const prodUnit = String(product?.unit ?? "PCS");

      if (qrMode === "__new__") {
        if (!qrBoxName) {
          warning = "Production was saved as Unboxed, but no new QR Box name was entered.";
        } else {
          const { error: boxError } = await supabase.rpc("balvi_save_warehouse_box" as never, {
            p_company_id: BALVI_COMPANY_ID,
            p_box_id: "",
            p_name: qrBoxName,
            p_location: qrBoxLocation,
            p_items: [{ product_id: productId, product_name: prodName, quantity: accepted, unit: prodUnit }],
          } as never);
          if (boxError) warning = `Production was saved as Unboxed, but QR Box creation failed: ${boxError.message}`;
        }
      } else {
        const [{ data: box }, { data: existingItems }] = await Promise.all([
          supabase.from("warehouse_boxes").select("id,name,location").eq("company_id", BALVI_COMPANY_ID).eq("id", qrMode).single(),
          supabase.from("warehouse_box_items").select("product_id,product_name,quantity,unit").eq("company_id", BALVI_COMPANY_ID).eq("box_id", qrMode),
        ]);
        if (!box) {
          warning = "Production was saved as Unboxed, but the selected QR Box was not found.";
        } else {
          const items = (existingItems ?? []).map((item) => ({
            product_id: item.product_id,
            product_name: String(item.product_name ?? ""),
            quantity: Number(item.quantity ?? 0),
            unit: String(item.unit ?? ""),
          }));
          const existing = items.find((i) => String(i.product_id) === String(productId));
          if (existing) {
            existing.quantity += accepted;
          } else {
            items.push({ product_id: productId, product_name: prodName, quantity: accepted, unit: prodUnit });
          }
          const { error: boxError } = await supabase.rpc("balvi_save_warehouse_box" as never, {
            p_company_id: BALVI_COMPANY_ID,
            p_box_id: String(box.id),
            p_name: String(box.name),
            p_location: String(box.location ?? ""),
            p_items: items,
          } as never);
          if (boxError) warning = `Production was saved as Unboxed, but packing into QR Box failed: ${boxError.message}`;
        }
      }
    } catch (e) {
      warning = `Production was saved as Unboxed, but QR Box packing failed: ${e instanceof Error ? e.message : "unknown error"}`;
    }
  }

  revalidatePath("/erp/production");
  revalidatePath("/erp/finished-goods");
  revalidatePath("/erp/finished-goods/finished-stock");
  revalidatePath("/erp/finished-goods/qr-boxes");
  revalidatePath("/erp");
  redirect(`/erp/production?saved=1${warning ? `&warning=${encodeURIComponent(warning)}` : ""}`);
}

export async function postDispatch(form: FormData) {
  return finish("/erp/dispatch", "balvi_post_dispatch", {
    p_company_id: BALVI_COMPANY_ID, p_idempotency_key: text(form,"idempotency_key"), p_dispatch_date: text(form,"dispatch_date",today()),
    p_product_id: number(form,"product_id"), p_quantity: number(form,"quantity"), p_ownership: text(form,"ownership"),
    p_owner_party: text(form,"owner_party"), p_party: text(form,"party"), p_order_ref: text(form,"order_ref"), p_challan: text(form,"challan"),
    p_vehicle: text(form,"vehicle"), p_destination: text(form,"destination"), p_remarks: text(form,"remarks"),
    p_authorized_by: text(form,"authorized_by"), p_authorization_reason: text(form,"authorization_reason"),
  });
}

export async function saveSettings(form: FormData) {
  return finish("/erp/settings", "balvi_update_settings", {
    p_company_id: BALVI_COMPANY_ID,
    p_quantity_precision: number(form,"quantity_precision",3),
  });
}

export async function reverseMaterialTransaction(form: FormData) {
  return finish("/erp/materials", "balvi_reverse_material_transaction", {
    p_company_id:BALVI_COMPANY_ID,p_transaction_id:text(form,"transaction_id"),p_idempotency_key:text(form,"idempotency_key"),p_reason:text(form,"reason"),
  });
}

export async function reverseFinishedInward(form: FormData) {
  return finish("/erp/finished-goods", "balvi_reverse_finished_inward", {
    p_company_id:BALVI_COMPANY_ID,p_transaction_id:number(form,"transaction_id"),p_idempotency_key:text(form,"idempotency_key"),p_reason:text(form,"reason"),
  });
}

export async function reverseProductionEntry(form: FormData) {
  return finish("/erp/production", "balvi_reverse_production", {
    p_company_id:BALVI_COMPANY_ID,p_production_id:number(form,"production_id"),p_idempotency_key:text(form,"idempotency_key"),p_reason:text(form,"reason"),
  });
}

export async function reverseDispatchEntry(form: FormData) {
  return finish("/erp/dispatch", "balvi_reverse_dispatch", {
    p_company_id:BALVI_COMPANY_ID,p_dispatch_id:number(form,"dispatch_id"),p_idempotency_key:text(form,"idempotency_key"),p_reason:text(form,"reason"),
  });
}

export async function saveParty(form:FormData){
  return finish("/erp/parties","balvi_save_party",{
    p_company_id:BALVI_COMPANY_ID,p_id:nullableId(form,"id"),p_name:text(form,"name"),p_kind:text(form,"kind"),
    p_phone:text(form,"phone"),p_email:text(form,"email"),p_address:text(form,"address"),
  });
}

export async function setMasterActive(form:FormData){
  const entity=text(form,"entity");const active=text(form,"active")==="true";
  const path=entity==="materials"?"/erp/materials":entity==="instruments"?"/erp/calibration":entity==="finished_products"?"/erp/finished-goods":"/erp/parties";
  return finish(path,"balvi_set_master_active",{
    p_company_id:BALVI_COMPANY_ID,p_entity:entity,p_text_id:text(form,"text_id"),p_numeric_id:number(form,"numeric_id"),p_active:active,
  });
}

export async function deleteFinishedProduct(form:FormData){
  const productId=number(form,"product_id");
  const supabase=await createClient();
  const {error}=await supabase.rpc("balvi_delete_finished_product" as never,{
    p_company_id:BALVI_COMPANY_ID,
    p_product_id:productId,
  } as never);
  if(error){
    const message=error.message.includes("Could not find the function")
      ? "Delete migration is not applied in Supabase."
      : error.message;
    redirect(`/erp/finished-goods?error=${encodeURIComponent(message)}`);
  }
  revalidatePath("/erp/finished-goods");
  revalidatePath("/erp");
  redirect("/erp/finished-goods?saved=1");
}

export async function saveProductionLocation(form: FormData) {
  return finish("/erp/production-master", "balvi_save_production_location", {
    p_company_id: BALVI_COMPANY_ID,
    p_name: text(form, "name"),
  });
}

export async function postProductionMaster(form: FormData) {
  return finish("/erp/production-master", "balvi_post_production_master", {
    p_company_id: BALVI_COMPANY_ID,
    p_idempotency_key: text(form, "idempotency_key"),
    p_material_id: text(form, "material_id"),
    p_process_name: text(form, "process_name"),
    p_process_location: text(form, "process_location"),
    p_entry_type: text(form, "entry_type", "Dispatched"),
    p_pieces: number(form, "pieces"),
    p_process_date: text(form, "process_date", today()),
    p_challan_no: text(form, "challan_no"),
    p_bill_no: text(form, "bill_no"),
    p_remarks: text(form, "remarks"),
  });
}

