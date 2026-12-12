"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { signOut } from "@/app/erp/actions";
import { RealtimeSync } from "@/components/realtime-sync";
import { GlobalSearch } from "@/components/global-search";

const navigation = [
  ["/erp", "Overview", "⌂"],
  ["/erp/materials", "Materials & Stock", "▦"],
  ["/erp/parties", "Customers & Suppliers", "♧"],
  ["/erp/calibration", "Calibration", "◉"],
  ["/erp/finished-goods", "Finished Goods", "▣"],
  ["/erp/production", "Production", "⚙"],
  ["/erp/dispatch", "Dispatch", "➜"],
  ["/erp/reports", "Reports", "▤"],
  ["/erp/backup", "Backup & Restore", "↻"],
  ["/erp/manual", "User Manual", "?"],
  ["/erp/settings", "Settings", "⚙"],
  ["/erp/admin", "Admin & Users", "♙"],
] as const;

export function AppShell({ children, displayName, companyName, roleKey, roleName }: { children: React.ReactNode; displayName: string; companyName: string; roleKey: string; roleName: string }) {
  const path = usePathname();
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Link href="/erp" className="brand-lockup sidebar-brand"><Image src="/balvi.ico" alt="BALVI logo" width={39} height={39} unoptimized className="brand-logo"/><span><b>BALVI</b><small>INDUSTRIAL CORPORATION</small></span></Link>
        <div className="company-chip">{companyName}</div>
        <nav aria-label="ERP modules">{navigation.map(([href,label,icon]) => <Link key={href} href={href} className={`nav-link ${path === href || (href !== "/erp" && path.startsWith(href)) ? "active" : ""}`}><span className="nav-icon">{icon}</span>{label}</Link>)}</nav>
        <div className="sidebar-footer"><RealtimeSync /></div>
      </aside>
      <div className="main-column">
        <header className="topbar" data-role={roleKey}><div><span className="eyebrow">BALVI ERP · {roleName}</span><strong>{companyName}</strong></div><div className="topbar-actions"><GlobalSearch /><div className="topbar-user"><span className="avatar">{(displayName || "B").slice(0,1).toUpperCase()}</span><span className="user-name">{displayName || "Company user"}</span><form action={signOut}><button className="button ghost" type="submit">Sign out</button></form></div></div></header>
        <main className="page-content">{children}</main>
      </div>
    </div>
  );
}
