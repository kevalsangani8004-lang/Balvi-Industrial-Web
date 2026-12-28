"use client";

import { useMemo, useState } from "react";

export type ReportDataset = {
  key: string;
  label: string;
  rows: Record<string, unknown>[];
};

function escapeHtml(value: unknown) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function humanizeHeader(key: string) {
  return key
    .replaceAll("_", " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

export function exportRowsToCsv(filename: string, rows: Record<string, unknown>[]) {
  const cols = [...new Set(rows.flatMap((r) => Object.keys(r)))];
  const quote = (v: unknown) => `"${String(v ?? "").replaceAll('"', '""')}"`;
  const csv = [
    cols.map(quote).join(","),
    ...rows.map((r) => cols.map((c) => quote(r[c])).join(",")),
  ].join("\r\n");
  const url = URL.createObjectURL(
    new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportRowsToPdf(
  title: string,
  subtitle: string,
  rows: Record<string, unknown>[],
) {
  const win = window.open("", "_blank", "width=1100,height=780");
  if (!win) {
    alert("Please allow pop-ups in your browser to download the PDF report.");
    return;
  }
  const cols = [...new Set(rows.flatMap((r) => Object.keys(r)))];
  const headerHtml = cols.map((c) => `<th>${escapeHtml(humanizeHeader(c))}</th>`).join("");
  const bodyHtml = rows.length
    ? rows
        .map(
          (row) =>
            `<tr>${cols
              .map((c) => `<td>${escapeHtml(row[c] ?? "")}</td>`)
              .join("")}</tr>`,
        )
        .join("")
    : `<tr><td colspan="${Math.max(cols.length, 1)}" style="text-align:center;padding:18px;color:#666">No matching records.</td></tr>`;

  const generatedAt = new Date().toLocaleString("en-IN");
  win.document.write(`<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(title)}</title>
  <style>
    body { font-family: Arial, sans-serif; margin: 24px; color: #111; }
    h1 { margin: 0 0 4px; font-size: 20px; }
    h2 { margin: 0 0 6px; font-size: 15px; font-weight: 600; color: #333; }
    .meta { font-size: 11px; color: #555; margin-bottom: 16px; }
    table { width: 100%; border-collapse: collapse; font-size: 10px; }
    th, td { border: 1px solid #ccc; padding: 6px 8px; text-align: left; vertical-align: top; word-break: break-word; }
    th { background: #f2f4f8; font-weight: 700; }
    tr:nth-child(even) td { background: #fafbfc; }
    @media print {
      body { margin: 10px; }
      @page { size: landscape; margin: 10mm; }
    }
  </style>
</head>
<body>
  <h1>BALVI INDUSTRIAL CORPORATION</h1>
  <h2>${escapeHtml(title)}</h2>
  <div class="meta">${escapeHtml(subtitle)} &nbsp;·&nbsp; Records: ${rows.length} &nbsp;·&nbsp; Generated: ${escapeHtml(generatedAt)}</div>
  <table>
    <thead><tr>${headerHtml}</tr></thead>
    <tbody>${bodyHtml}</tbody>
  </table>
</body>
</html>`);
  win.document.close();
  win.focus();
  setTimeout(() => win.print(), 250);
}

export function ExportButtons({
  filename,
  title,
  subtitle,
  rows,
}: {
  filename: string;
  title: string;
  subtitle?: string;
  rows: Record<string, unknown>[];
}) {
  return (
    <div className="button-row">
      <button
        type="button"
        className="button small"
        onClick={() => exportRowsToCsv(filename, rows)}
      >
        Download CSV
      </button>
      <button
        type="button"
        className="button small"
        onClick={() => exportRowsToPdf(title, subtitle ?? "BALVI ERP Report", rows)}
      >
        Download PDF
      </button>
    </div>
  );
}

export function CustomReportExporter({
  datasets,
  from,
  to,
}: {
  datasets: ReportDataset[];
  from: string;
  to: string;
}) {
  const [selectedKey, setSelectedKey] = useState(datasets[0]?.key ?? "");
  const [query, setQuery] = useState("");

  const activeDataset =
    datasets.find((d) => d.key === selectedKey) ?? datasets[0];

  const filteredRows = useMemo(() => {
    const rows = activeDataset?.rows ?? [];
    const term = query.trim().toLowerCase();
    if (!term) return rows;
    return rows.filter((row) =>
      Object.values(row).some((val) =>
        String(val ?? "").toLowerCase().includes(term),
      ),
    );
  }, [activeDataset, query]);

  const slug = (activeDataset?.key ?? "report") + (query.trim() ? `-${query.trim().replace(/[^a-z0-9-_]+/gi, "_")}` : "");
  const subtitle = `Period: ${from} to ${to}${query.trim() ? ` · Filter: "${query.trim()}"` : ""}`;
  const previewCols = [...new Set(filteredRows.flatMap((r) => Object.keys(r)))].slice(0, 8);

  return (
    <div className="form-stack">
      <div className="form-grid" style={{ alignItems: "end" }}>
        <div className="field">
          <label htmlFor="custom-report-type">Report Type</label>
          <select
            id="custom-report-type"
            value={selectedKey}
            onChange={(e) => setSelectedKey(e.target.value)}
          >
            {datasets.map((d) => (
              <option key={d.key} value={d.key}>
                {d.label} ({d.rows.length})
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="custom-report-query">
            Filter by Item / Product / Batch ID / Party (e.g. KM-15)
          </label>
          <input
            id="custom-report-query"
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="e.g. KM-15, Unit 3, cutting, BIC-261228-001…"
          />
        </div>
        <div className="button-row" style={{ paddingBottom: 2 }}>
          <button
            type="button"
            className="button primary small"
            onClick={() =>
              exportRowsToCsv(`BIC_${slug}_${from}_${to}.csv`, filteredRows)
            }
          >
            Download CSV
          </button>
          <button
            type="button"
            className="button small"
            onClick={() =>
              exportRowsToPdf(
                `${activeDataset?.label ?? "Custom Report"}`,
                subtitle,
                filteredRows,
              )
            }
          >
            Download PDF
          </button>
        </div>
      </div>

      <p className="small-text">
        Showing <b>{filteredRows.length}</b> matching record
        {filteredRows.length === 1 ? "" : "s"}
        {query.trim() ? ` for "${query.trim()}"` : ""}.
      </p>

      {filteredRows.length > 0 && previewCols.length > 0 && (
        <div className="table-wrap" style={{ maxHeight: 260, overflow: "auto" }}>
          <table>
            <thead>
              <tr>
                {previewCols.map((col) => (
                  <th key={col}>{humanizeHeader(col)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filteredRows.slice(0, 15).map((row, idx) => (
                <tr key={idx}>
                  {previewCols.map((col) => (
                    <td key={col}>{String(row[col] ?? "")}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {filteredRows.length > 15 && (
            <p className="small-text" style={{ padding: "8px 10px" }}>
              Previewing first 15 of {filteredRows.length} rows — all{" "}
              {filteredRows.length} matching rows will be included in CSV / PDF.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
