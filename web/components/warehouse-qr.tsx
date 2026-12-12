"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

type BarcodeDetectorApi = new (options: { formats: string[] }) => {
  detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue: string }>>;
};

declare global {
  interface Window {
    BarcodeDetector?: BarcodeDetectorApi;
  }
}

export function WarehouseCameraScanner() {
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    let stopped = false;

    async function start() {
      if (!window.BarcodeDetector) {
        setError("This browser does not support camera QR scanning. Scan the printed QR with your phone camera instead.");
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
          audio: false,
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        const detector = new window.BarcodeDetector({ formats: ["qr_code"] });
        while (!stopped) {
          if (!videoRef.current) break;
          const codes = await detector.detect(videoRef.current);
          const code = codes[0]?.rawValue;
          if (code) {
            try {
              const url = new URL(code, window.location.origin);
              if (url.pathname.startsWith("/erp/warehouse/scan") && url.searchParams.get("box")) {
                setOpen(false);
                router.push(`${url.pathname}${url.search}`);
                break;
              }
            } catch {
              setError("The scanned QR code is not a BALVI warehouse action.");
            }
          }
          await new Promise((resolve) => window.setTimeout(resolve, 300));
        }
      } catch {
        setError("Camera access was not available. Allow camera permission or use your phone camera.");
      }
    }

    void start();
    return () => {
      stopped = true;
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    };
  }, [open, router]);

  return (
    <div>
      <button type="button" className="button primary" onClick={() => { setError(""); setOpen(true); }}>Scan QR with phone camera</button>
      {open && (
        <div className="qr-scanner">
          <div className="qr-scanner-head"><b>Warehouse QR Scanner</b><button type="button" className="button small" onClick={() => setOpen(false)}>Close</button></div>
          <video ref={videoRef} muted playsInline />
        </div>
      )}
      {error && <div className="notice warn qr-scanner-error">{error}</div>}
    </div>
  );
}
