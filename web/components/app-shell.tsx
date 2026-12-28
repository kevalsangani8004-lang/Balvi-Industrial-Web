"use client";

import Image from "next/image";
import { SectionLink as Link } from "@/components/workspace";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { signOut } from "@/app/erp/actions";
import { GlobalSearch } from "@/components/global-search";
import { RealtimeSync } from "@/components/realtime-sync";

const navigation = [
  { href: "/erp", label: "Dashboard", icon: "▦", tone: "blue" },
  { href: "/erp/materials", label: "Material Management", icon: "▤", tone: "purple" },
  { href: "/erp/production-master", label: "Production Master", icon: "⚙", tone: "amber" },
  { href: "/erp/finished-goods", label: "Finished Products", icon: "▣", tone: "green" },
  { href: "/erp/warehouse", label: "Warehouse", icon: "▥", tone: "teal" },
  { href: "/erp/calibration", label: "Calibration & Instruments", icon: "◷", tone: "amber" },
  { href: "/erp/admin", label: "Admin & Users", icon: "♙", tone: "rose" },
  { href: "/erp/backup", label: "Backup & Settings", icon: "⚙", tone: "teal" },
  { href: "/erp/manual", label: "User Manual", icon: "ⓘ", tone: "purple" },
  { href: "/erp/parties", label: "Parties & Masters", icon: "♧", tone: "teal" },
] as const;
export function AppShell({ children, displayName, companyName, roleKey, roleName }: { children: React.ReactNode; displayName: string; companyName: string; roleKey: string; roleName: string }) {
  const path = usePathname();
  const finished = path.startsWith("/erp/finished-goods") || ["/erp/production", "/erp/dispatch"].includes(path);
  const title = path.startsWith("/erp/warehouse") || path === "/erp/finished-goods/qr-boxes" ? "Warehouse" : path === "/erp" ? "Inventory Dashboard" : finished ? "Finished Product Management" : ["/erp/materials", "/erp/transactions", "/erp/ledger"].includes(path) ? "Material Management" : path === "/erp/calibration" ? "Calibration & Measuring Instruments" : path === "/erp/reports" ? "Reports & Export" : path === "/erp/settings" ? "Company Settings" : navigation.find(item => item.href === path)?.label ?? "BALVI ERP";
  const [date, setDate] = useState("");
  useEffect(() => {
    const updateDate = () => setDate(new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date()));
    updateDate(); const timer = setInterval(updateDate, 60000);
    return () => clearInterval(timer);
  }, []);
  return <div className="app-shell">
    <a className="skip-link" href="#main-content">Skip to content</a>
    <aside className="sidebar">
      <Link href="/erp" className="brand-lockup sidebar-brand" aria-label={`${companyName} home`}><Image src="/balvi.ico" alt="" width={35} height={35} unoptimized className="brand-logo" /><span><b>BALVI</b><small>INDUSTRIAL<br />CORPORATION</small></span></Link>
      <nav aria-label="Main navigation">{navigation.map(item => {
        const active = item.href === "/erp/warehouse" ? path.startsWith("/erp/warehouse") || path === "/erp/finished-goods/qr-boxes" : item.href === "/erp/finished-goods" ? finished && path !== "/erp/finished-goods/qr-boxes" : item.href === "/erp/materials" ? ["/erp/materials", "/erp/transactions", "/erp/ledger", "/erp/reports"].includes(path) : item.href === "/erp/backup" ? path === item.href || path === "/erp/settings" : path === item.href;
        return <Link key={item.href} href={item.href} className={`nav-link ${active ? "active" : ""}`} aria-current={active ? "page" : undefined}><span className={`nav-icon icon-${item.tone}`} aria-hidden="true">{item.icon}</span><span>{item.label}</span></Link>;
      })}</nav>
      <div className="sidebar-footer"><span>INVENTORY CONTROL SYSTEM<br />Company web edition · v0.1</span><RealtimeSync /></div>
    </aside>
    <div className="main-column">
      <header className="topbar" data-role={roleKey}>
        <div className="topbar-title"><h1>{title}</h1><p>{date || "BALVI INDUSTRIAL CORPORATION"}</p></div>
        <div className="top-actions">
          <span className="identity-chip" title={companyName}>{displayName || "Company user"} · {roleName}</span>
          <form action={signOut}><button className="button small sign-out" type="submit">Sign out</button></form>
          <GlobalSearch />
          <Link className="button" href="/erp/materials#transactions">＋ Stock Entry</Link>
          <Link className="button primary" href="/erp/materials#new-material">＋ Add Material</Link>
        </div>
      </header>
      <main id="main-content" className="page-content" tabIndex={-1}>{children}</main>
    </div>
  </div>;
}
