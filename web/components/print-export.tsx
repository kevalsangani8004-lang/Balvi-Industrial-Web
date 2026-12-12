"use client";

export function PrintButton({ label = "Print", className = "button small" }: { label?: string; className?: string }) {
  return <button type="button" className={className} onClick={() => window.print()}>{label}</button>;
}
