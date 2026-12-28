"use client";

import { useState } from "react";

export function ProductionLocationField({ locations }: { locations: string[] }) {
  const [showAdd, setShowAdd] = useState(false);

  return (
    <div className="field">
      <label htmlFor="process_location_select">Location for Process *</label>
      <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
        <select
          id="process_location_select"
          name="process_location"
          required
          defaultValue={locations[0] ?? ""}
          style={{ flex: 1, minWidth: 0 }}
        >
          {locations.map((loc) => (
            <option key={loc} value={loc}>
              {loc}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="button small"
          onClick={() => setShowAdd((prev) => !prev)}
          title="Add a new process location"
        >
          {showAdd ? "Close" : "＋ Add Location"}
        </button>
      </div>
      {showAdd && (
        <div style={{ display: "flex", gap: 6, marginTop: 6 }}>
          <input
            type="text"
            name="name"
            form="add-production-location-form"
            placeholder="New location name…"
            required
            style={{ flex: 1, minWidth: 0 }}
          />
          <button
            type="submit"
            form="add-production-location-form"
            className="button small primary"
          >
            Save
          </button>
        </div>
      )}
    </div>
  );
}
