"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { BALVI_COMPANY_ID } from "@/lib/company";

export type SignInState = { error?: string };

export async function signIn(_previous: SignInState, formData: FormData): Promise<SignInState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  if (!email || !password) return { error: "Enter your company email and password." };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error: "Sign-in failed. Check your details or contact your BALVI administrator." };

  const { data: verified } = await supabase.auth.getClaims();
  const claims = verified?.claims;
  if (!claims?.sub) {
    await supabase.auth.signOut();
    return { error: "Your account is not active for BALVI INDUSTRIAL CORPORATION." };
  }
  const { data: membership } = await supabase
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
