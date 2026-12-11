"use client";

import { useEffect,useState } from "react";
import { useRouter } from "next/navigation";
import { createBrowserClient } from "@supabase/ssr";
import { BALVI_COMPANY_ID } from "@/lib/company";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "@/lib/supabase/config";

const tables=["materials","material_transactions","parties","instruments","calibration_records","finished_products","production_entries","dispatch_entries","finished_stock_transactions","company_memberships","role_permissions","erp_settings"];
export function RealtimeSync(){
  const router=useRouter();const [status,setStatus]=useState("Connecting");
  useEffect(()=>{
    const supabase=createBrowserClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY);let refreshTimer:ReturnType<typeof setTimeout>|undefined;
    let channel=supabase.channel(`balvi-company-${BALVI_COMPANY_ID}`);
    for(const table of tables){channel=channel.on("postgres_changes",{event:"*",schema:"public",table,filter:`company_id=eq.${BALVI_COMPANY_ID}`},()=>{if(refreshTimer)clearTimeout(refreshTimer);refreshTimer=setTimeout(()=>router.refresh(),400);});}
    channel.subscribe((state)=>{setStatus(state==="SUBSCRIBED"?"Live sync":state==="CHANNEL_ERROR"||state==="TIMED_OUT"?"Reconnect needed":"Connecting");});
    return()=>{if(refreshTimer)clearTimeout(refreshTimer);void supabase.removeChannel(channel);};
  },[router]);
  return <span className="sync-status"><i className={`status-dot ${status==="Live sync"?"":"status-wait"}`}/>{status}</span>;
}
