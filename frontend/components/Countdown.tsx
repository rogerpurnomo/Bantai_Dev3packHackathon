"use client";
import { useEffect, useState } from "react";
import { Timer } from "lucide-react";
import { formatCountdown } from "@/lib/format";

/** Current unix time in seconds, re-rendering every second. */
export function useNowSecs(): number {
  const [now, setNow] = useState(() => Date.now() / 1000);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now() / 1000), 1000);
    return () => clearInterval(id);
  }, []);
  return now;
}

export default function Countdown({ secondsLeft }: { secondsLeft: number }) {
  const expired = secondsLeft <= 0;
  return (
    <span
      className={`inline-flex items-center gap-space-xs rounded-full px-space-md py-1.5 text-label-lg tabular-nums ${expired ? "bg-surface-container-highest text-on-surface-variant" : "bg-surface-container-low text-plum"}`}
    >
      <Timer size={16} strokeWidth={1.75} aria-hidden />
      {expired ? "Expired" : `Expires in ${formatCountdown(secondsLeft)}`}
    </span>
  );
}
