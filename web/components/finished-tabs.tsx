"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const tabs=[
  ["/erp/finished-goods","Product Master"],
  ["/erp/finished-goods/production-entry","Production Entry"],
  ["/erp/finished-goods/finished-stock","Finished Stock"],
  ["/erp/finished-goods/rejections","Reject / Rejections"],
  ["/erp/finished-goods/dispatch","Dispatch"],
  ["/erp/finished-goods/product-history","Product History"],
  ["/erp/finished-goods/qr-boxes","QR Boxes"],
  ["/erp/finished-goods/reports","Production Reports"],
] as const;

export function FinishedTabs(){
  const path=usePathname();
  return <nav className="workspace-tabs" aria-label="Finished product sections">
    {tabs.map(([href,label])=><Link className={(path===href||(href.endsWith("production-entry")&&path==="/erp/production")||(href.endsWith("dispatch")&&path==="/erp/dispatch")||(href.endsWith("reports")&&path==="/erp/reports"))?"active":""} href={href} key={href}>{label}</Link>)}
  </nav>;
}

