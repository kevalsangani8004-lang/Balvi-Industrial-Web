YªçŠx-®éÜj×¢ëiºÚ+Š§j[h‘éÜ¢éíãÓ¢Ö¥¢ëiºÙbë5"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { BALVI_COMPANY_ID } from "@/lib/company";

export type SignInState = { error?: string };

export async function signIn(_previous: SignInState, formData: FormData): Promise<SignInState> {
  const email = String(formData.get("email") ?? "").trim();
  constÛNí¢G§²ÚîÆ­yÔ { data: membership } = await supabase
    .from("company_memberships")
    .select("status")
    .eq("company_id", BALVI_COMPANY_ID)
    .eq("user_id", claims.sub)
    .maybeSingle();
  if (membership?.status !== "active") {
    await supabase.auth.signOut();
    return { error: "Your account is not active for BALVI INDUSTRIAL CORPORATION." };
  }
  redirect("/erp");
}
