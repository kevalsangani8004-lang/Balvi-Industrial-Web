"use client";

import { useEffect, useRef, useState } from "react";
import { createBrowserClient } from "@supabase/ssr";
import { useRouter } from "next/navigation";
import { BALVI_COMPANY_ID } from "@/lib/company";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "@/lib/supabase/config";

type SearchResult = { label: string; detail: string; href: string };

export function GlobalSearch() {
  const router = useRouter();
  const boxRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        boxRef.current?.querySelector<HTMLInputElement>("input")?.focus();
      }
    };
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);

  useEffect(() => {
    const term = query.trim().toLowerCase();
    if (!term) return;
    let cancelled = false;

    const timer = window.setTimeout(async () => {
      const supabase = createBrowserClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
      const [parties, instruments, products] = await Promise.all([
        supabase.from("parties").select("name,kind,phone").eq("company_id", BALVI_COMPANY_ID).limit(2000),
        supabase.from("instruments").select("code,name,serial_number").eq("company_id", BALVI_COMPANY_ID).limit(2000),
        supabase.from("finished_products").select("code,name,part_no").eq("company_id", BALVI_COMPANY_ID).limit(2000),
      ]);
      const found: SearchResult[] = [];
      for (const row of parties.data ?? []) {
        const text = [row.name, row.kind, row.phone].join(" ");
        if (text.toLowerCase().includes(term)) found.push({ label: String(row.name), detail: "Customers & Suppliers", href: "/erp/parties" });
      }
      for (const row of instruments.data ?? []) {
        const text = [row.code, row.name, row.serial_number].join(" ");
        if (text.toLowerCase().includes(term)) found.push({ label: `${row.code} · ${row.name}`, detail: "Calibration", href: "/erp/calibration" });
      }
      for (const row of products.data ?? []) {
        const text = [row.code, row.name, row.part_no].join(" ");
        if (text.toLowerCase().includes(term)) found.push({ label: `${row.code} · ${row.name}`, detail: "Finished Goods", href: "/erp/finished-goods" });
      }
      if (cancelled) return;
      setResults(found.slice(0, 12));
      setOpen(true);
    }, 180);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [query]);

  return (
    <div className="global-search" ref={boxRef}>
      <input
        type="search"
        value={query}
        onChange={(event) => { setQuery(event.target.value); if (!event.target.value.trim()) { setResults([]); setOpen(false); } }}
        onFocus={() => query && setOpen(true)}
        placeholder="Search parties, instruments, products..."
        aria-label="Search ERP records"
      />
      {open && (
        <div className="global-search-results">
          {results.length ? results.map((result, index) => (
            <button
              type="button"
              className="global-result"
              key={`${result.href}-${result.label}-${index}`}
              onClick={() => { setOpen(false); setQuery(""); router.push(result.href); }}
            >
              <b>{result.label}</b>
              <span>{result.detail}</span>
            </button>
          )) : <div className="global-search-empty">No matching records found.</div>}
        </div>
      )}
    </div>
  );
}

