"use client";

import { useSyncExternalStore } from "react";
import { getSlowCount, subscribeSlow } from "@/lib/api";

export default function WakeHint() {
  const slow = useSyncExternalStore(subscribeSlow, getSlowCount, () => 0);
  if (slow === 0) return null;
  return (
    <div className="rounded-lg bg-sky-50 p-3 text-sm text-sky-800">
      Waking the backend (free hosting can take up to a minute)…
    </div>
  );
}
