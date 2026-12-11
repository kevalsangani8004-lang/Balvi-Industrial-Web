YªçŠx-®éÜj×¢ëiºÚ+Š§j[h‘éÜ¢éíç­¢Ö¥¢ëiºÙbë5"use client";

import { useEffect,useState } from "react";
import { useRouter } from "next/navigation";
import { createBrowserClient } from "@supabase/ssr";
import { BALVI_COMPANY_ID } from "@/lib/company";

const tables=["materials","material_transactions","parties","instruments","calibration_records","finished_products","production_entries","dispatch_entries","finished_sß]-¢G§²ÚîÆ­yÑte)=>{setStatus(state==="SUBSCRIBED"?"Live sync":state==="CHANNEL_ERROR"||state==="TIMED_OUT"?"Reconnect needed":"Connecting");});
    return()=>{if(refreshTimer)clearTimeout(refreshTimer);void supabase.removeChannel(channel);};
  },[router]);
  return <span className="sync-status"><i className={`status-dot ${status==="Live sync"?"":"status-wait"}`}/>{status}</span>;
}
