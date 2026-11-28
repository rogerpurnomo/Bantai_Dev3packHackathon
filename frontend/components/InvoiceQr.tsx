"use client";

import { useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Download, Link2 } from "lucide-react";

/** Renders the backend's solanaPayUrl. The QR is never stored anywhere. */
export default function InvoiceQr({ solanaPayUrl, invoicePda }: { solanaPayUrl: string; invoicePda: string }) {
  const [copied, setCopied] = useState(false);
  const svgId = "bantai-qr";

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(solanaPayUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const handleDownload = () => {
    const svg = document.getElementById(svgId);
    if (!svg) return;
    const svgData = new XMLSerializer().serializeToString(svg);
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0);
      const link = document.createElement("a");
      link.download = `bantai-qr-${invoicePda.slice(0, 8)}.png`;
      link.href = canvas.toDataURL("image/png");
      link.click();
    };
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svgData);
  };

  return (
    <div className="flex flex-col items-center gap-space-sm">
      <div className="rounded-lg bg-surface-container-lowest p-space-md ring-1 ring-surface-container">
        <QRCodeSVG id={svgId} value={solanaPayUrl} size={272} level="M" bgColor="#FFFFFF" fgColor="#000000" />
      </div>
      <div className="flex gap-space-md text-label-md text-on-surface-variant">
        <button type="button" onClick={handleCopy} className="inline-flex items-center gap-space-xs hover:text-plum cursor-pointer">
          <Link2 size={14} strokeWidth={1.75} aria-hidden />
          {copied ? "Copied!" : "Copy payment link"}
        </button>
        <button type="button" onClick={handleDownload} className="inline-flex items-center gap-space-xs hover:text-plum cursor-pointer">
          <Download size={14} strokeWidth={1.75} aria-hidden />
          Download QR
        </button>
      </div>
    </div>
  );
}
