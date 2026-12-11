YªçŠx-®éÜj×¢ëiºÚ+Š§j[h‘éÜ¢éíï­Ó¢Ö¥¢ëiºÙbë5"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { signOut } from "@/app/erp/actions";
import { RealtimeSync } from "@/components/realtime-sync";

const navigation = [
  ["/erp", "Overview", "âŒ‚"],
  ["/erp/materials", "Materials & Stock", "â–¦"],
  ["/erp/parties", "Customers & Suppliers", ç]í¢G§²ÚîÆ­yÖ><div className="topbar-user"><span className="avatar">{(displayName || "B").slice(0,1).toUpperCase()}</span><span className="user-name">{displayName || "Company user"}</span><form action={signOut}><button className="button ghost" type="submit">Sign out</button></form></div></header>
        <main className="page-content">{children}</main>
      </div>
    </div>
  );
}
