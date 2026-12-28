import "server-only";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_URL } from "./config";

export function createAdminClient() {
  const secret=process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if(!secret) throw new Error("Admin actions need SUPABASE_SERVICE_ROLE_KEY set as a server-only deployment environment variable.");
  return createClient(SUPABASE_URL,secret,{auth:{autoRefreshToken:false,persistSession:false}});
}

