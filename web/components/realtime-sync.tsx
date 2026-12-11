"use client";

import { useEffect,useState } from "react";
import { useRouter } from "next/navigation";
import { createBrowserClient } from "@supabase/ssr";
import { BALVI_COMPANY_ID } from "@/lib/company";

const tables=["materials","material_transactions","parties","instruments","calibration_records","finished_products","production_entries","dispatch_entries","finished_stock_transactions","company_memberships","role_permissions","erp_settings"];
export function RealtimeSync(){
  const router=useRouter();const hasConfig=Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL&&process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);const [status,setStatus]=useState(hasConfig?"Connecting":"Setup needed");
  useEffect(()=>{
    const url=process.env.NEXT_PUBLIC_SUPABASE_URL;const key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    if(!url||!key)return;
    const supabase=createBrowserClient(url,key);let refreshTimer:ReturnType<typeof setTimeout>|undefined;
    let channel=supabase.channel(`balvi-company-${BALVI_COMPANY_ID}`);
    for(const table of tables){channel=channel.on("postgres_changes",{event:"*",schema:"public",table,filter:`company_id=eq.${BALVI_COMPANY_ID}`},()=>{if(refreshTimer)clearTimeout(refreshTimer);refreshTimer=setTimeout(()=>router.refresh(),400);});}
    channel.subscribe((state)=>{setStatus(state==="SUBSCRIBED"?"Live sync":state==="CHANNEL_ERROR"||state==="TIMED_OUT"?"Reconnect needed":"Connecting");});
    return()=>{if(refreshTimer)clearTimeout(refreshTimer);void supabase.removeChannel(channel);};
  },[router]);
  return <span className="sync-status"><i className={`status-dot ${status==="Live sync"?"":"status-wait"}`}/>{status}</span>;
}
