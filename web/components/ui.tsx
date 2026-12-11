import type { ReactNode } from "react";

export function PageHeader({ eyebrow = "BALVI ERP", title, description, actions }: { eyebrow?: string; title: string; description?: string; actions?: ReactNode }) {
  return <div className="page-heading"><div><p className="eyebrow">{eyebrow}</p><h1>{title}</h1>{description && <p className="muted">{description}</p>}</div>{actions && <div className="top-actions">{actions}</div>}</div>;
}

export function Panel({ title, description, actions, children, className = "" }: { title: string; description?: string; actions?: ReactNode; children: ReactNode; className?: string }) {
  return <section className={`panel ${className}`}><div className="panel-head"><div><h2>{title}</h2>{description && <p className="muted">{description}</p>}</div>{actions}</div>{children}</section>;
}

export function Metric({ label, value, tone }: { label: string; value: string | number; tone?: "good" | "warn" | "bad" }) {
  return <div className="kpi"><strong>{value}</strong><span>{label}</span>{tone && <i className={`tag ${tone}`} style={{ marginTop: 7, fontStyle: "normal" }}>{tone === "good" ? "On track" : tone === "warn" ? "Attention" : "Action needed"}</i>}</div>;
}

export function Notice({ children, kind = "info" }: { children: ReactNode; kind?: "info" | "warn" | "error" }) {
  return <div className={`notice ${kind}`}>{children}</div>;
}

export function Field({ label, name, type = "text", required, defaultValue, options, step, min, max, placeholder, className = "", readOnly }: {
  label: string; name: string; type?: string; required?: boolean; defaultValue?: string | number | boolean | null; options?: string[]; step?: string; min?: string; max?: string; placeholder?: string; className?: string; readOnly?: boolean;
}) {
  const safeValue=defaultValue===null||defaultValue===undefined?undefined:typeof defaultValue==="boolean"?String(defaultValue):defaultValue;
  return <div className={`field ${className}`}><label htmlFor={name}>{label}</label>{options ? <select id={name} name={name} required={required} defaultValue={String(defaultValue ?? options[0])}>{options.map((o) => <option key={o} value={o}>{o}</option>)}</select> : type === "textarea" ? <textarea id={name} name={name} required={required} defaultValue={safeValue} placeholder={placeholder} /> : <input id={name} name={name} type={type} required={required} defaultValue={safeValue} step={step} min={min} max={max} placeholder={placeholder} readOnly={readOnly} />}</div>;
}

export function ChoiceField({ label, name, choices, required, defaultValue }: { label: string; name: string; choices: { value: string; label: string }[]; required?: boolean; defaultValue?: string }) {
  return <div className="field"><label htmlFor={name}>{label}</label><select id={name} name={name} required={required} defaultValue={defaultValue ?? choices[0]?.value}>{choices.map((choice) => <option key={choice.value} value={choice.value}>{choice.label}</option>)}</select></div>;
}

export function Hidden({ name, value }: { name: string; value: string }) {
  return <input type="hidden" name={name} value={value} />;
}

export function DataTable({ columns, rows, empty = "No records yet." }: { columns: { key: string; label: string; render?: (row: Record<string, unknown>) => ReactNode }[]; rows: Record<string, unknown>[]; empty?: string }) {
  if (!rows.length) return <div className="empty-state">{empty}</div>;
  return <div className="table-wrap"><table><thead><tr>{columns.map((col) => <th key={col.key}>{col.label}</th>)}</tr></thead><tbody>{rows.map((row, i) => <tr key={String(row.id ?? row.code ?? row.entry_no ?? row.dispatch_no ?? i)}>{columns.map((col) => <td key={col.key}>{col.render ? col.render(row) : String(row[col.key] ?? "—")}</td>)}</tr>)}</tbody></table></div>;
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
