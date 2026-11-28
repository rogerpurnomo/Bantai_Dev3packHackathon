"use client";
import { useSyncExternalStore } from "react";

const noSubscribe = () => () => {};

export default function Footer() {
  // The layout is prerendered, so the year is read in the browser (null on the server).
  const year = useSyncExternalStore(noSubscribe, () => new Date().getFullYear(), () => null);
  return (
    <footer className="w-full py-space-xl">
      <div className="mx-auto w-full max-w-page px-margin text-center text-label-md text-on-surface-variant">
        © {year ?? ""}{year ? " " : ""}Bantai. Calm, instant QR payments.
      </div>
    </footer>
  );
}
