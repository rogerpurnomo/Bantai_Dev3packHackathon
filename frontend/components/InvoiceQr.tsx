"use client";

import { useState } from "react";
import { QRCodeSVG } from "qrcode.react";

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
    <div>
      <div className="mb-4 flex justify-center">
        <div className="rounded-xl border-2 border-gray-100 bg-white p-4">
          <QRCodeSVG id={svgId} value={solanaPayUrl} size={256} level="M" bgColor="#FFFFFF" fgColor="#000000" />
        </div>
      </div>
      <p className="mb-4 text-center text-sm text-gray-600">Scan with a Solana Pay wallet (Phantom, Solflare) to pay</p>
      <div className="flex gap-3">
        <button
          type="button"
          onClick={handleCopy}
          className="flex-1 rounded-lg border border-gray-300 px-4 py-2 font-medium text-gray-700 transition-colors hover:bg-gray-50"
        >
          {copied ? "Copied!" : "Copy URL"}
        </button>
        <button
          type="button"
          onClick={handleDownload}
          className="flex-1 rounded-lg border border-gray-300 px-4 py-2 font-medium text-gray-700 transition-colors hover:bg-gray-50"
        >
          Download QR
        </button>
      </div>
    </div>
  );
}
