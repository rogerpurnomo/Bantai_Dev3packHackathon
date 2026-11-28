"use client";
import { useSyncExternalStore } from "react";
import { getSlowCount, subscribeSlow } from "@/lib/api";
import { Banner, Spinner } from "./ui";
import { CloudCog } from "lucide-react";

/** Shown while any backend request has been pending for more than 5 s (Render free tier cold start). */
export default function WakeHint() {
  const slow = useSyncExternalStore(subscribeSlow, getSlowCount, () => 0);
  if (slow === 0) return null;
  return (
    <Banner tone="info" icon={CloudCog} title="Connecting… this can take up to a minute" action={<Spinner />}>
      The Bantai server runs on free hosting and sleeps when idle. It is waking up now.
    </Banner>
  );
}
