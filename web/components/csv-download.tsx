"use client";

export function CsvDownload({filename,rows}:{filename:string;rows:Record<string,unknown>[]}){
  function download(){
    const cols=[...new Set(rows.flatMap(r=>Object.keys(r)))];
    const quote=(v:unknown)=>`"${String(v??"").replaceAll('"','""')}"`;
    const csv=[cols.map(quote).join(","),...rows.map(r=>cols.map(c=>quote(r[c])).join(","))].join("\r\n");
    const url=URL.createObjectURL(new Blob(["\uFEFF",csv],{type:"text/csv;charset=utf-8"}));
    const a=document.createElement("a");a.href=url;a.download=filename;a.click();URL.revokeObjectURL(url);
  }
  return <button type="button" className="button small" onClick={download}>Download CSV</button>;
}

export function JsonDownload({filename,data}:{filename:string;data:unknown}){
  function download(){const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:"application/json"}));const a=document.createElement("a");a.href=url;a.download=filename;a.click();URL.revokeObjectURL(url);}
  return <button type="button" className="button primary" onClick={download}>Download backup</button>;
}
