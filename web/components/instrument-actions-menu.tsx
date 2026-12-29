"use client";

import { useEffect, useRef, useState } from "react";
import { setMasterActive } from "@/app/erp/actions";

export function InstrumentActionsMenu({
  id,
  code,
  name,
  instrumentType,
  make,
  serialNumber,
  range,
  resolution,
  location,
  lastCalibrationDate,
  dueDate,
  certificate,
  agency,
  status,
  active,
  canDeactivate,
}: {
  id: string;
  code: string;
  name: string;
  instrumentType: string;
  make: string;
  serialNumber: string;
  range: string;
  resolution: string;
  location: string;
  lastCalibrationDate: string;
  dueDate: string;
  certificate: string;
  agency: string;
  status: string;
  active: boolean;
  canDeactivate: boolean;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onOutside(event: MouseEvent) {
      if (ref.current && !ref.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    if (open) {
      document.addEventListener("mousedown", onOutside);
    }
    return () => document.removeEventListener("mousedown", onOutside);
  }, [open]);

  function handlePrint() {
    setOpen(false);
    const win = window.open("", "_blank", "width=760,height=640");
    if (!win) {
      alert("Please allow pop-ups to print this instrument card.");
      return;
    }
    const esc = (v: string) =>
      v.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
    win.document.write(`<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${esc(code)} — ${esc(name)}</title>
  <style>
    body { font-family: Arial, sans-serif; margin: 28px; color: #111; }
    h1 { font-size: 18px; margin: 0 0 4px; }
    h2 { font-size: 14px; margin: 0 0 18px; color: #444; font-weight: 600; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    th, td { border: 1px solid #ccc; padding: 8px 10px; text-align: left; }
    th { width: 35%; background: #f2f4f8; }
  </style>
</head>
<body>
  <h1>BALVI INDUSTRIAL CORPORATION</h1>
  <h2>Instrument Calibration Card — ${esc(code)}</h2>
  <table>
    <tr><th>Instrument ID</th><td>${esc(code)}</td></tr>
    <tr><th>Instrument Name</th><td>${esc(name)}</td></tr>
    <tr><th>Instrument Type</th><td>${esc(instrumentType || "—")}</td></tr>
    <tr><th>Make / Manufacturer</th><td>${esc(make || "—")}</td></tr>
    <tr><th>Serial Number</th><td>${esc(serialNumber || "—")}</td></tr>
    <tr><th>Range / Capacity</th><td>${esc(range || "—")}</td></tr>
    <tr><th>Resolution / Least Count</th><td>${esc(resolution || "—")}</td></tr>
    <tr><th>Location</th><td>${esc(location || "—")}</td></tr>
    <tr><th>Last Calibration</th><td>${esc(lastCalibrationDate || "—")}</td></tr>
    <tr><th>Next Due Date</th><td>${esc(dueDate || "—")}</td></tr>
    <tr><th>Certificate No.</th><td>${esc(certificate || "—")}</td></tr>
    <tr><th>Calibration Agency</th><td>${esc(agency || "—")}</td></tr>
    <tr><th>Status</th><td>${esc(status)}</td></tr>
  </table>
</body>
</html>`);
    win.document.close();
    win.focus();
    setTimeout(() => win.print(), 200);
  }

  return (
    <div className="actions-menu" ref={ref}>
      <button
        type="button"
        className="actions-trigger"
        aria-label={`Actions for ${code}`}
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((prev) => !prev)}
      >
        ⋮
      </button>
      {open && (
        <div className="actions-dropdown" role="menu">
          <a
            role="menuitem"
            className="actions-item"
            href={`?edit=${encodeURIComponent(id)}#edit-instrument-${encodeURIComponent(id)}`}
            onClick={() => setOpen(false)}
          >
            Edit
          </a>
          <button type="button" role="menuitem" className="actions-item" onClick={handlePrint}>
            Print
          </button>
          <a
            role="menuitem"
            className="actions-item actions-primary"
            href={`?calibrate=${encodeURIComponent(id)}#record-calibration`}
            onClick={() => setOpen(false)}
          >
            Calibrate
          </a>
          {canDeactivate && (
            <form action={setMasterActive}>
              <input type="hidden" name="entity" value="instruments" />
              <input type="hidden" name="text_id" value={id} />
              <input type="hidden" name="active" value={active ? "false" : "true"} />
              <button
                type="submit"
                role="menuitem"
                className="actions-item actions-danger"
                onClick={() => setOpen(false)}
              >
                {active ? "Delete / Deactivate" : "Reactivate"}
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
