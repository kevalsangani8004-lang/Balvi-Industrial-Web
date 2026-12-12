"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { signOut } from "@/app/erp/actions";
import { RealtimeSync } from "@/components/realtime-sync";
import { GlobalSearch } from "@/components/global-search";

const navigation = [
  ["/erp", "Dashboard", "▦"],
  ["/erp/materials", "Materials Master", "▤"],
  ["/erp/finished-goods", "Finished Products", "▣"],
  ["/erp/calibration", "Calibration & Instruments", "◷"],
  ["/erp/admin", "Admin & Users", "♙"],
  ["/erp/settings", "Backup & Settings", "⚙"],
  ["/erp/manual", "User Manual", "?"],
] as const;

export function AppShell({ children, displayName, companyName, roleKey, roleName }: { children: React.ReactNode; displayName: string; companyName: string; roleKey: string; roleName: string }) {
  const path = usePathname();
  const titles: Record<string,string> = {
    "/erp": "Inventory Dashboard",
    "/erp/materials": "Materials Master",
    "/erp/transactions": "Stock Transactions",
    "/erp/ledger": "Stock Ledger",
    "/erp/warehouse": "Warehouse",
    "/erp/finished-goods": "Finished Product Management",
    "/erp/finished-goods/production-entry": "Production Entry",
    "/erp/finished-goods/finished-stock": "Finished Stock",
    "/erp/finished-goods/rejections": "Reject / Rejections",
    "/erp/finished-goods/dispatch": "Dispatch",
    "/erp/finished-goods/product-history": "Product History",
    "/erp/finished-goods/qr-boxes": "QR Boxes",
    "/erp/finished-goods/reports": "Production Reports",
    "/erp/calibration": "Calibration & Instruments",
    "/erp/reports": "Reports & Export",
    "/erp/settings": "Backup & Settings",
    "/erp/manual": "User Manual",
    "/erp/admin": "Admin & Users",
  };
  const title = Object.keys(titles).sort((a,b)=>b.length-a.length).find((href)=>href=== "/erp" ? path === "/erp" : path.startsWith(href));
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Link href="/erp" className="brand-lockup sidebar-brand"><Image src="/balvi.ico" alt="BALVI logo" width={39} height={39} unoptimized className="brand-logo"/><span><b>BALVI</b><small>INDUSTRIAL CORPORATION</small></span></Link>
        <div className="company-chip">{companyName}</div>
        <nav aria-label="ERP modules">{navigation.map(([href,label,icon]) => <Link key={href} href={href} className={`nav-link ${path === href || (href !== "/erp" && path.startsWith(href)) ? "active" : ""}`}><span className="nav-icon">{icon}</span>{label}</Link>)}</nav>
        <div className="sidebar-footer"><RealtimeSync /></div>
      </aside>
      <div className="main-column">
        <header className="topbar" data-role={roleKey}><div><h1>{title ? titles[title] : "BALVI ERP"}</h1><p className="muted">{new Date().toLocaleDateString(undefined,{weekday:"long",year:"numeric",month:"long",day:"numeric"})}</p></div><div className="topbar-actions"><span className="topbar-context">{displayName || "Keval"} · {roleName || "Owner"} · This computer</span><GlobalSearch /><Link className="button secondary" href="/erp/transactions">+ Stock Entry</Link><Link className="button" href="/erp/materials">+ Add Material</Link><div className="topbar-user"><span className="avatar">{(displayName || "B").slice(0,1).toUpperCase()}</span><span className="user-name">{displayName || "Company user"}</span><form action={signOut}><button className="button ghost" type="submit">Sign out</button></form></div></div></header>
        <main className="page-content">{children}</main>
      </div>
    </div>
  );
}
