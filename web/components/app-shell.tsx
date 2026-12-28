"use client";

import Image from "next/image";
import { SectionLink as Link } from "@/components/workspace";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { signOut } from "@/app/erp/actions";
import { GlobalSearch } from "@/components/global-search";
import { RealtimeSync } from "@/components/realtime-sync";
import { ThemeToggle } from "@/components/theme-toggle";

const navigation = [
  { href: "/erp", label: "Dashboard", icon: "▦", tone: "blue" },
  { href: "/erp/materials", label: "Material Management", icon: "▤", tone: "purple" },
  { href: "/erp/production-master", label: "Production Master", icon: "⚙", tone: "amber" },
  { href: "/erp/finished-goods", label: "Finished Products", icon: "▣", tone: "green" },
  { href: "/erp/warehouse", label: "Warehouse", icon: "▥", tone: "teal" },
  { href: "/erp/calibration", label: "Calibration & Instruments", icon: "◷", tone: "amber" },
  { href: "/erp/reports", label: "Reports & Export", icon: "◫", tone: "blue" },
  { href: "/erp/parties", label: "Parties & Masters", icon: "♧", tone: "teal" },
  { href: "/erp/admin", label: "Admin & Users", icon: "♙", tone: "rose" },
  { href: "/erp/backup", label: "Backup & Settings", icon: "⛭", tone: "teal" },
  { href: "/erp/manual", label: "User Manual", icon: "ⓘ", tone: "purple" },
] as const;

export function AppShell({
  children,
  displayName,
  companyName,
  roleKey,
  roleName,
}: {
  children: React.ReactNode;
  displayName: string;
  companyName: string;
  roleKey: string;
  roleName: string;
}) {
  const path = usePathname();
  const finished =
    path.startsWith("/erp/finished-goods") ||
    ["/erp/production", "/erp/dispatch"].includes(path);
  const title =
    path.startsWith("/erp/warehouse") || path === "/erp/finished-goods/qr-boxes"
      ? "Warehouse"
      : path === "/erp"
        ? "Inventory Dashboard"
        : finished
          ? "Finished Product Management"
          : ["/erp/materials", "/erp/transactions", "/erp/ledger"].includes(path)
            ? "Material Management"
            : path === "/erp/production-master"
              ? "Production Master"
              : path === "/erp/calibration"
                ? "Calibration & Measuring Instruments"
                : path === "/erp/reports"
                  ? "Reports & Export"
                  : path === "/erp/settings"
                    ? "Company Settings"
                    : navigation.find((item) => item.href === path)?.label ?? "BALVI ERP";

  const [date, setDate] = useState("");
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    const updateDate = () =>
      setDate(
        new Intl.DateTimeFormat("en-GB", {
          weekday: "long",
          day: "numeric",
          month: "long",
          year: "numeric",
        }).format(new Date()),
      );
    updateDate();
    const timer = setInterval(updateDate, 60000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (window.localStorage.getItem("balvi-sidebar-collapsed") === "1") {
      setCollapsed(true);
    }
  }, []);

  function toggleSidebar() {
    setCollapsed((prev) => {
      const next = !prev;
      window.localStorage.setItem("balvi-sidebar-collapsed", next ? "1" : "0");
      return next;
    });
  }

  return (
    <div className={`app-shell ${collapsed ? "sidebar-collapsed" : ""}`}>
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <aside className="sidebar">
        <div className="sidebar-head">
          <Link
            href="/erp"
            className="brand-lockup sidebar-brand"
            aria-label={`${companyName} home`}
          >
            <Image
              src="/balvi.ico"
              alt=""
              width={34}
              height={34}
              unoptimized
              className="brand-logo"
            />
            <span className="brand-copy">
              <b>BALVI</b>
              <small>
                INDUSTRIAL
                <br />
                CORPORATION
              </small>
            </span>
          </Link>
          <button
            type="button"
            className="sidebar-collapse-btn"
            onClick={toggleSidebar}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? "»" : "«"}
          </button>
        </div>
        <nav aria-label="Main navigation">
          {navigation.map((item) => {
            const active =
              item.href === "/erp/warehouse"
                ? path.startsWith("/erp/warehouse") || path === "/erp/finished-goods/qr-boxes"
                : item.href === "/erp/finished-goods"
                  ? finished && path !== "/erp/finished-goods/qr-boxes"
                  : item.href === "/erp/materials"
                    ? ["/erp/materials", "/erp/transactions", "/erp/ledger"].includes(path)
                    : item.href === "/erp/backup"
                      ? path === item.href || path === "/erp/settings"
                      : path === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`nav-link ${active ? "active" : ""}`}
                aria-current={active ? "page" : undefined}
                title={item.label}
              >
                <span className={`nav-icon icon-${item.tone}`} aria-hidden="true">
                  {item.icon}
                </span>
                <span className="nav-label">{item.label}</span>
              </Link>
            );
          })}
        </nav>
        <div className="sidebar-footer">
          <span>
            INVENTORY CONTROL SYSTEM
            <br />
            Liquid Glass Edition · v1.0
          </span>
          <RealtimeSync />
        </div>
      </aside>
      <div className="main-column">
        <header className="topbar" data-role={roleKey}>
          <div className="topbar-title">
            <div className="breadcrumb" aria-label="Breadcrumb">
              <Link href="/erp">BALVI ERP</Link>
              <span aria-hidden="true">/</span>
              <span>{title}</span>
            </div>
            <h1>{title}</h1>
            <p>{date || "BALVI INDUSTRIAL CORPORATION"}</p>
          </div>
          <div className="top-actions">
            <GlobalSearch />
            <Link
              href="/erp/calibration"
              className="button small glass-icon-btn"
              title="View alerts & calibrations"
              aria-label="Alerts"
            >
              <span aria-hidden="true">🔔</span>
            </Link>
            <ThemeToggle />
            <span className="identity-chip" title={companyName}>
              {displayName || "Company user"} · {roleName}
            </span>
            <form action={signOut}>
              <button className="button small sign-out" type="submit">
                Sign out
              </button>
            </form>
            <Link className="button small" href="/erp/materials#transactions">
              ＋ Stock Entry
            </Link>
            <Link className="button primary small" href="/erp/materials#new-material">
              ＋ Add Material
            </Link>
          </div>
        </header>
        <main id="main-content" className="page-content" tabIndex={-1}>
          {children}
        </main>
      </div>
    </div>
  );
}
