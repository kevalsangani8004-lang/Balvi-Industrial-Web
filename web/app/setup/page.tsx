YªçŠx-®éÜj×¢ëiºÚ+Š§j[h‘éÜ¢éíã¿¢Ö¥¢ëiºÙbë5import Link from "next/link";
import Image from "next/image";

export default function SetupPage(){
  return <main className="login-wrap"><section className="login-card" style={{width:"min(650px,100%)"}}>
    <div className="brand-lockup"><Image src="/balvi.ico" alt="BALVI logo" width={39} height={39} unoptimized className="brand-logo"/><span><b>BALVI</b><small>INDUSTRIAL Ûo-¢G§²ÚîÆ­yÕ_KEY</code> is required for Admin user creation functions. Never prefix it with <code>NEXT_PUBLIC_</code>.</p>
    <p className="small-text">Before sign-in works, apply both SQL migrations and create the first company administrator as described in <Link href="/manual" style={{color:"var(--green)",fontWeight:700}}>the deployment guide</Link>.</p>
  </section></main>;
}
