import QRCode from "qrcode";
import { headers } from "next/headers";
import { WarehouseCameraScanner } from "@/components/warehouse-qr";
import { PageHeader, Panel } from "@/components/ui";
import { PrintButton } from "@/components/print-export";

export default async function WarehousePage() {
  const requestHeaders=await headers();
  const forwardedProto=requestHeaders.get("x-forwarded-proto");
  const forwardedHost=requestHeaders.get("x-forwarded-host")??requestHeaders.get("host");
  const deploymentOrigin=forwardedHost?`${forwardedProto??"https"}://${forwardedHost}`:"";
  const baseUrl=(process.env.NEXT_PUBLIC_SITE_URL??deploymentOrigin).replace(/\/$/,"");

  const actions=[
    {label:"Warehouse Stock Movement",description:"Record inward receipts or outward issues",action:"stock-entry"},
    {label:"Warehouse Stock Ledger",description:"Open running stock balances",action:"ledger"},
  ];
  const labels=await Promise.all(actions.map(async (item)=>{
    const payload=`${baseUrl}/erp/warehouse/scan?action=${item.action}`;
    return {...item,payload,qr:await QRCode.toDataURL(payload,{width:220,margin:1,errorCorrectionLevel:"M"})};
  }));

  return <>
    <PageHeader eyebrow="WAREHOUSE CONTROL" title="Warehouse" description="Use one warehouse QR to open mobile stock-entry or ledger workflows. No individual product codes are used." actions={<><WarehouseCameraScanner/><PrintButton label="Print warehouse QR"/></>}/>
    <Panel title="Warehouse QR actions" description="Print and place these QR codes at the warehouse entrance or stock counters.">
      <div className="qr-label-grid">{labels.map((item)=><article className="qr-label" key={item.action}>
        <img src={item.qr} alt={`${item.label} QR code`} width={160} height={160}/>
        <div><b>BALVI WAREHOUSE</b><strong>{item.label}</strong><span>{item.description}</span></div>
      </article>)}</div>
    </Panel>
  </>;
}
