"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, type ComponentProps, type ReactNode } from "react";

export function SectionLink({ href, onClick, ...props }: ComponentProps<typeof Link>) {
  return <Link href={href} {...props} onClick={event => {
    onClick?.(event);
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const url = new URL(String(href), window.location.origin);
    if (url.pathname === window.location.pathname && url.search === window.location.search && url.hash) {
      event.preventDefault();
      window.location.hash = url.hash;
      window.dispatchEvent(new Event("hashchange"));
    }
  }} />;
}

type WorkspaceTab = { id: string; label: string; content: ReactNode };

export function WorkspaceTabs({ tabs, defaultTab, links = [] }: { tabs: WorkspaceTab[]; defaultTab?: string; links?: { href: string; label: string }[] }) {
  const [selected, setSelected] = useState(defaultTab ?? tabs[0]?.id);
  const prefix = useId();
  useEffect(() => {
    const sync = () => {
      const id = window.location.hash.slice(1);
      if (tabs.some(tab => tab.id === id)) setSelected(id);
      else if (id === "new-material" && tabs.some(tab => tab.id === "master")) setSelected("master");
    };
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, [tabs]);
  function select(id: string) {
    setSelected(id);
    window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}#${id}`);
  }
  return <>
    <div className="workspace-navigation">
    <div className="workspace-tabs" role="tablist" aria-label="Module sections">
      {tabs.map((tab, index) => <button key={tab.id} id={`${prefix}-${tab.id}-tab`} type="button" role="tab" aria-selected={selected === tab.id} aria-controls={`${prefix}-${tab.id}-panel`} tabIndex={selected === tab.id ? 0 : -1} onClick={() => select(tab.id)} onKeyDown={event => {
        const next = event.key === "ArrowRight" ? (index + 1) % tabs.length : event.key === "ArrowLeft" ? (index - 1 + tabs.length) % tabs.length : event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1 : -1;
        if (next >= 0) { event.preventDefault(); select(tabs[next].id); document.getElementById(`${prefix}-${tabs[next].id}-tab`)?.focus(); }
      }}>{tab.label}</button>)}
    </div>
    {links.length > 0 && <nav className="workspace-links no-print" aria-label="Related workflows">{links.map(link => <Link className="button small" key={link.href} href={link.href}>{link.label} ↗</Link>)}</nav>}
    </div>
    {tabs.map(tab => <div key={tab.id} id={`${prefix}-${tab.id}-panel`} role="tabpanel" aria-labelledby={`${prefix}-${tab.id}-tab`} hidden={selected !== tab.id} tabIndex={0}>{tab.content}</div>)}
  </>;
}

export function FinishedNavigation({ active }: { active: "master" | "production" | "dispatch" | "reports" }) {
  return <nav className="workspace-tabs" aria-label="Finished product sections">
    <SectionLink className={active === "master" ? "active" : ""} href="/erp/finished-goods#master" aria-current={active === "master" ? "page" : undefined}>Product Master</SectionLink>
    <Link className={active === "production" ? "active" : ""} href="/erp/production" aria-current={active === "production" ? "page" : undefined}>Production Entry</Link>
    <SectionLink href="/erp/finished-goods#stock">Finished Stock</SectionLink>
    <Link className={active === "dispatch" ? "active" : ""} href="/erp/dispatch" aria-current={active === "dispatch" ? "page" : undefined}>Dispatch</Link>
    <SectionLink href="/erp/finished-goods#history">Product History</SectionLink>
    <Link className={active === "reports" ? "active" : ""} href="/erp/reports" aria-current={active === "reports" ? "page" : undefined}>Production Reports</Link>
  </nav>;
}

export function FormDialog({ title, trigger, children, id }: { title: string; trigger: string; children: ReactNode; id?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  const heading = useId();
  useEffect(() => {
    const open = () => { if (id && window.location.hash === `#${id}` && !ref.current?.open) ref.current?.showModal(); };
    open(); window.addEventListener("hashchange", open);
    return () => window.removeEventListener("hashchange", open);
  }, [id]);
  return <>
    <button type="button" className="button primary" onClick={() => ref.current?.showModal()}>{trigger}</button>
    <dialog ref={ref} className="form-dialog" aria-labelledby={heading} onClick={event => { if (event.target === ref.current) ref.current?.close(); }} onClose={() => {
      if (id && window.location.hash === `#${id}`) window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
    }}>
      <div className="dialog-head"><h2 id={heading}>{title}</h2><button type="button" className="button" aria-label="Close dialog" onClick={() => ref.current?.close()}>✕</button></div>
      {children}
    </dialog>
  </>;
}

export function PrintButton() {
  return <button type="button" className="button small no-print" onClick={() => window.print()}>Print / PDF</button>;
}

export function TableView({ columns, rows, empty, searchPlaceholder, filters = [] }: {
  columns: { key: string; label: string }[];
  rows: { key: string; cells: ReactNode[]; search: string; values: Record<string, string> }[];
  empty: string; searchPlaceholder?: string; filters?: { key: string; label: string; options: string[] }[];
}) {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Record<string, string>>({});
  const visible = rows.filter(row => row.search.includes(query.toLocaleLowerCase().trim()) && filters.every(filter => !selected[filter.key] || row.values[filter.key] === selected[filter.key]));
  return <>
    {(searchPlaceholder || filters.length > 0) && <div className="toolbar no-print">
      {searchPlaceholder && <input type="search" aria-label={searchPlaceholder} placeholder={searchPlaceholder} value={query} onChange={event => setQuery(event.target.value)} />}
      {filters.map(filter => <select key={filter.key} aria-label={filter.label} value={selected[filter.key] ?? ""} onChange={event => setSelected({ ...selected, [filter.key]: event.target.value })}><option value="">{filter.label}</option>{filter.options.map(option => <option key={option}>{option}</option>)}</select>)}
      <span className="record-count" role="status">{visible.length} {visible.length === 1 ? "record" : "records"}</span>
      <PrintButton />
    </div>}
    <div className="table-wrap">{visible.length ? <table><thead><tr>{columns.map(column => <th key={column.key} scope="col">{column.label}</th>)}</tr></thead><tbody>{visible.map(row => <tr key={row.key}>{row.cells.map((cell, index) => <td key={columns[index].key}>{cell}</td>)}</tr>)}</tbody></table> : <div className="empty-state">{query || Object.values(selected).some(Boolean) ? "No records match these filters." : empty}</div>}</div>
  </>;
}
