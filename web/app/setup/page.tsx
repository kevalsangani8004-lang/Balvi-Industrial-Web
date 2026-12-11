import Link from "next/link";
import Image from "next/image";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "@/lib/supabase/config";

export default function SetupPage(){
  return <main className="login-wrap"><section className="login-card" style={{width:"min(650px,100%)"}}>
    <div className="brand-lockup"><Image src="/balvi.ico" alt="BALVI logo" width={39} height={39} unoptimized className="brand-logo"/><span><b>BALVI</b><small>INDUSTRIAL CORPORATION</small></span></div>
    <p className="eyebrow">DEPLOYMENT CONFIGURATION</p><h1>Connect this web app to Supabase</h1>
    <p className="muted">The Vercel deployment is missing the public Supabase project settings. Add these values under Project Settings → Environment Variables, then redeploy.</p>
    <div className="notice info"><b>NEXT_PUBLIC_SUPABASE_URL</b><span>{SUPABASE_URL}</span><div className="divider"/><b>NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</b><span>{SUPABASE_PUBLISHABLE_KEY}</span></div>
    <p className="small-text" style={{marginTop:18}}>The server-only <code>SUPABASE_SERVICE_ROLE_KEY</code> is required for Admin user creation functions. Never prefix it with <code>NEXT_PUBLIC_</code>.</p>
    <p className="small-text">Before sign-in works, apply both SQL migrations and create the first company administrator as described in <Link href="/manual" style={{color:"var(--green)",fontWeight:700}}>the deployment guide</Link>.</p>
  </section></main>;
}
