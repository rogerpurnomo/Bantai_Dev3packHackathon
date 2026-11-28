import { ArrowUpRight, Clock, Timer, X } from "lucide-react";
import type { InvoiceStatus } from "@/lib/api";
import { Chip, IconChip, type Icon, type Tone } from "./ui";

// Binding decision 7: Pending lavender, Paid lime, Expired grey, Cancelled rose.
const STATUS: Record<InvoiceStatus, { tone: Tone; icon: Icon }> = {
  Pending: { tone: "lavender", icon: Clock },
  Paid: { tone: "lime", icon: ArrowUpRight },
  Expired: { tone: "grey", icon: Timer },
  Cancelled: { tone: "rose", icon: X },
};

export function StatusChip({ status }: { status: InvoiceStatus }) {
  const s = STATUS[status];
  return (
    <Chip tone={s.tone} icon={status === "Paid" ? ArrowUpRight : undefined}>
      {status}
    </Chip>
  );
}

export function StatusIcon({ status }: { status: InvoiceStatus }) {
  const s = STATUS[status];
  return <IconChip icon={s.icon} tone={s.tone} />;
}
