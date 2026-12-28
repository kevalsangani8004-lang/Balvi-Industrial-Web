"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { BALVI_COMPANY_ID } from "@/lib/company";

function value(form:FormData,key:string,fallback=""){return String(form.get(key)??fallback).trim();}

async function authorize(permission:string){
  const supabase=await createClient();
  const {data:verified}=await supabase.auth.getClaims();
  const claims=verified?.claims;
  if(!claims?.sub)redirect("/sign-in");
  const {data,error}=await supabase.rpc("balvi_has_permission" as never,{p_company_id:BALVI_COMPANY_ID,p_permission_key:permission} as never);
  if(error||data!==true)redirect("/erp/admin?error=You+do+not+have+permission+for+this+action");
  return {supabase,userId:String(claims.sub)};
}

export async function createCompanyUser(form:FormData){
  const {supabase}=await authorize("users.manage");
  const email=value(form,"email").toLowerCase();const displayName=value(form,"display_name");const password=String(form.get("password")??"");const roleId=value(form,"role_id");
  if(!email||!displayName||password.length<12||!roleId)redirect("/erp/admin?error=Enter+all+fields+and+a+temporary+password+of+at+least+12+characters");
  try{
    const admin=createAdminClient();
    const {data:role,error:roleError}=await supabase.from("company_roles").select("id,role_key").eq("company_id",BALVI_COMPANY_ID).eq("id",roleId).maybeSingle();
    if(roleError)throw new Error(roleError.message);
    if(!role)throw new Error("Selected role was not found.");
    const {data,error}=await admin.auth.admin.createUser({email,password,email_confirm:true,user_metadata:{display_name:displayName}});
    if(error||!data.user)throw new Error(error?.message??"Could not create account.");
    const {error:membershipError}=await admin.from("company_memberships").insert({company_id:BALVI_COMPANY_ID,user_id:data.user.id,role_id:roleId,display_name:displayName,email,status:"active"});
    if(membershipError){await admin.auth.admin.deleteUser(data.user.id);throw new Error(membershipError.message);}
  }catch(error){redirect(`/erp/admin?error=${encodeURIComponent(error instanceof Error?error.message:"Admin setup is not ready")}`);}
  revalidatePath("/erp/admin");redirect("/erp/admin?saved=user-created");
}

export async function setUserStatus(form:FormData){
  const {supabase}=await authorize("users.manage");const target=value(form,"user_id");const roleId=value(form,"role_id");const status=value(form,"status");
  if(!target||!roleId||!( ["active","disabled"] as string[]).includes(status))redirect("/erp/admin?error=Invalid+company+user+status");
  const {error}=await supabase.rpc("balvi_admin_update_member" as never,{p_company_id:BALVI_COMPANY_ID,p_target_user_id:target,p_role_id:roleId,p_status:status} as never);
  if(error)redirect(`/erp/admin?error=${encodeURIComponent(error.message)}`);
  revalidatePath("/erp/admin");redirect("/erp/admin?saved=user-updated");
}

export async function assignUserRole(form:FormData){
  const {supabase}=await authorize("users.manage");const target=value(form,"user_id");const roleId=value(form,"role_id");const status=value(form,"status","active");
  if(!target||!roleId||!( ["active","disabled"] as string[]).includes(status))redirect("/erp/admin?error=Choose+a+valid+user+and+role");
  const {error}=await supabase.rpc("balvi_admin_update_member" as never,{p_company_id:BALVI_COMPANY_ID,p_target_user_id:target,p_role_id:roleId,p_status:status} as never);
  if(error)redirect(`/erp/admin?error=${encodeURIComponent(error.message)}`);
  revalidatePath("/erp/admin");redirect("/erp/admin?saved=role-updated");
}

export async function updateRolePermission(form:FormData){
  const {supabase}=await authorize("permissions.manage");const roleId=value(form,"role_id");const permission=value(form,"permission_key");const allowed=form.get("allowed")==="on";
  const {error}=await supabase.rpc("balvi_update_role_permission" as never,{p_company_id:BALVI_COMPANY_ID,p_role_id:roleId,p_permission_key:permission,p_allowed:allowed} as never);
  if(error)redirect(`/erp/admin?error=${encodeURIComponent(error.message)}`);
  revalidatePath("/erp/admin");redirect("/erp/admin?saved=permission-updated");
}

