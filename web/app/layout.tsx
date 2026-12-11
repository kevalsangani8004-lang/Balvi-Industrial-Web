import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "BALVI Industrial Corporation ERP",
  description: "BALVI Industrial Corporation enterprise resource planning",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
