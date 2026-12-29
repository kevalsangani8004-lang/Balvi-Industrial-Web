"use client";

import { useState } from "react";

export function ProductionQrBoxField({
  boxes,
}: {
  boxes: { id: string; name: string; location: string }[];
}) {
  const [mode, setMode] = useState("");

  return (
    <>
      <div className="field">
        <label htmlFor="qr_box_mode_select">Pack into QR Box (Optional)</label>
        <select
          id="qr_box_mode_select"
          name="qr_box_mode"
          value={mode}
          onChange={(e) => setMode(e.target.value)}
        >
          <option value="">Leave Unboxed (default)</option>
          <option value="__new__">＋ Create a new QR Box</option>
          {boxes.map((b) => (
            <option key={b.id} value={b.id}>
              {b.id} · {b.name}
              {b.location ? ` (${b.location})` : ""}
            </option>
          ))}
        </select>
      </div>
      {mode === "__new__" && (
        <>
          <div className="field">
            <label htmlFor="qr_box_name_input">New Box Name *</label>
            <input
              id="qr_box_name_input"
              name="qr_box_name"
              type="text"
              required
              placeholder="e.g. Box B"
            />
          </div>
          <div className="field">
            <label htmlFor="qr_box_location_input">Box Location</label>
            <input
              id="qr_box_location_input"
              name="qr_box_location"
              type="text"
              placeholder="e.g. Rack A2"
            />
          </div>
        </>
      )}
    </>
  );
}
