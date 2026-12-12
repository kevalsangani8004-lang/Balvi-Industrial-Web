import Link from "next/link";
import { Notice, PageHeader, Panel } from "@/components/ui";

export default async function WarehouseScanPage({searchParams}:{searchParams:Promise<{action?:string}>}) {
  const params=await searchParams;
  if(params.action==="stock-entry") {
    return <><PageHeader eyebrow="WAREHOUSE QR" title="Warehouse stock movement" description="Signed-in mobile access for stock entry."/><Panel title="Stock movement"><div className="button-row"><Link className="button primary" href="/erp/transactions">Open Stock Transactions</Link><Link className="button" href="/erp/warehouse">Back to Warehouse</Link></div></Panel></>;
  }
  if(params.action==="ledger") {
    return <><PageHeader eyebrow="WAREHOUSE QR" title="Warehouse stock ledger" description="Signed-in mobile access for running balances."/><Panel title="Stock ledger"><div className="button-row"><Link className="button primary" href="/erp/ledger">Open Stock Ledger</Link><Link className="button" href="/erp/warehouse">Back to Warehouse</Link></div></Panel></>;
  }
  return <><PageHeader eyebrow="WAREHOUSE QR" title="Invalid warehouse QR" description="This QR code is not a valid BALVI warehouse action."/><Notice kind="error">No warehouse action was detected.</Notice></>;
}
