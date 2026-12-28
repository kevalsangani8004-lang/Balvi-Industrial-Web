import type { ReactNode } from "react";
import { TableView } from "@/components/workspace";

export function PageHeader({ eyebrow = "BALVI ERP", title, description, actions }: { eyebrow?: string; title: string; description?: string; actions?: ReactNode }) {
  return <div className="page-heading"><div><p className="eyebrow">{eyebrow}</p><h1>{title}</h1>{description && <p className="muted">{description}</p>}</div>{actions && <div className="top-actions">{actions}</div>}</div>;
}

export function Panel({ title, description, actions, children, className = "" }: { title: string; description?: string; actions?: ReactNode; children: ReactNode; className?: string }) {
  return <section className={`panel ${className}`}><div className="panel-head"><div><h2>{title}</h2>{description && <p className="muted">{description}</p>}</div>{actions}</div>{children}</section>;
}

export function Metric({ label, value, tone, description }: { label: string; value: string | number; tone?: "good" | "warn" | "bad"; description?: string }) {
  return <div className={`kpi ${tone ? `tone-${tone}` : ""}`}><span className="metric-label">{label}</span><strong>{value}</strong>{description && <span className="metric-description">{description}</span>}</div>;
}

export function Notice({ children, kind = "info" }: { children: ReactNode; kind?: "info" | "warn" | "error" }) {
  return <div className={`notice ${kind}`}>{children}</div>;
}

export function Field({ label, name, type = "text", required, defaultValue, options, step, min, max, placeholder, className = "", readOnly }: {
  label: string; name: string; type?: string; required?: boolean; defaultValue?: string | number | boolean | null; options?: string[]; step?: string; min?: string; max?: string; placeholder?: string; className?: string; readOnly?: boolean;
}) {
  const id = `${name}-${crypto.randomUUID()}`;
  const safeValue=defaultValue===null||defaultValue===undefined?undefined:typeof defaultValue==="boolean"?String(defaultValue):defaultValue;
  return <div className={`field ${className}`}><label htmlFor={id}>{label}</label>{options ? <select id={id} name={name} required={required} defaultValue={String(defaultValue ?? options[0])}>{options.map((o) => <option key={o} value={o}>{o}</option>)}</select> : type === "textarea" ? <textarea id={id} name={name} required={required} defaultValue={safeValue} placeholder={placeholder} /> : <input id={id} name={name} type={type} required={required} defaultValue={safeValue} step={step} min={min} max={max} placeholder={placeholder} readOnly={readOnly} />}</div>;
}

export function ChoiceField({ label, name, choices, required, defaultValue }: { label: string; name: string; choices: { value: string; label: string }[]; required?: boolean; defaultValue?: string }) {
  const id = `${name}-${crypto.randomUUID()}`;
  return <div className="field"><label htmlFor={id}>{label}</label><select id={id} name={name} required={required} defaultValue={defaultValue ?? choices[0]?.value}>{choices.map((choice) => <option key={choice.value} value={choice.value}>{choice.label}</option>)}</select></div>;
}

export function Hidden({ name, value }: { name: string; value: string }) {
  return <input type="hidden" name={name} value={value} />;
}

export function DataTable({ columns, rows, empty = "No records yet.", searchPlaceholder, filters = [] }: { columns: { key: string; label: string; render?: (row: Record<string, unknown>) => ReactNode }[]; rows: Record<string, unknown>[]; empty?: string; searchPlaceholder?: string; filters?: { key: string; label: string }[] }) {
  return <TableView columns={columns.map(({ key, label }) => ({ key, label }))} empty={empty} searchPlaceholder={searchPlaceholder} filters={filters.map(filter => ({ ...filter, options: [...new Set(rows.map(row => String(row[filter.key] ?? "")).filter(Boolean))].sort() }))} rows={rows.map((row, index) => ({
    key: String(row.id ?? row.code ?? row.entry_no ?? row.dispatch_no ?? index),
    search: Object.values(row).filter(value => typeof value === "string" || typeof value === "number").join(" ").toLocaleLowerCase(),
    values: Object.fromEntries(filters.map(filter => [filter.key, String(row[filter.key] ?? "")])),
    cells: columns.map(column => column.render ? column.render(row) : String(row[column.key] ?? "—")),
  }))} />;
}

export function ErrorNotice({ error }: { error?: string }) {
  if (!error) return null;
  return <div className="notice error" role="alert">{error.replace(/[+]/g, " ")}</div>;
}

export function formatNumber(value: unknown) {
  const n = Number(value ?? 0);
  return Number.isFinite(n) ? new Intl.NumberFormat("en-IN", { maximumFractionDigits: 3 }).format(n) : "0";
}

export function dateInput() {
  return new Date().toISOString().slice(0, 10);
}

export function stockBadge(value: number, min = 0) {
  if (value <= 0) return <span className="tag bad">Out of stock</span>;
  if (min > 0 && value <= min) return <span className="tag warn">Low stock</span>;
  return <span className="tag good">In stock</span>;
}
