"use client";

import { useEffect, useState } from "react";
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
    <div className={`text-sm font-medium ${expired ? "text-red-600" : "text-gray-700"}`}>
      {expired ? "Expired" : `Expires in ${formatCountdown(secondsLeft)}`}
    </div>
  );
}
