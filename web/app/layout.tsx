import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "BALVI Industrial Corporation ERP",
  description: "BALVI Industrial Corporation enterprise resource planning",
};

const themeScript = `(function(){try{var t=localStorage.getItem('balvi-theme');if(t!=='dark'&&t!=='light'){t=window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';}document.documentElement.setAttribute('data-theme',t);}catch(e){}})();`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
