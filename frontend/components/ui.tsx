import type { ComponentType, ReactNode } from "react";
import { LoaderCircle, type LucideProps } from "lucide-react";

export type Icon = ComponentType<LucideProps>;

// Button styles from the Stitch style sheet (pill shapes, 48px tall).
const BTN_BASE =
  "inline-flex h-12 items-center justify-center gap-space-sm rounded-full px-6 text-label-lg transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-50";
export const btn = {
  primary: `${BTN_BASE} bg-primary-container text-on-primary hover:bg-primary`,
  secondary: `${BTN_BASE} bg-canvas text-plum hover:bg-surface-container`,
  inverted: `${BTN_BASE} bg-inverse-surface text-inverse-on-surface hover:bg-primary`,
  outlined: `${BTN_BASE} border border-outline-variant bg-surface-container-lowest text-plum hover:border-plum`,
  white: `${BTN_BASE} bg-surface-container-lowest text-plum shadow-card hover:bg-surface-container-low`,
  small: "inline-flex h-8 shrink-0 whitespace-nowrap items-center justify-center gap-space-xs rounded-full px-4 text-label-md transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-50",
};

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-card bg-surface-container-lowest p-space-lg shadow-card ${className}`}>{children}</section>;
}

export type Tone = "neutral" | "lime" | "lavender" | "grey" | "rose";
const CHIP_TONE: Record<Tone, string> = {
  neutral: "bg-surface-container-high text-on-surface-variant",
  lime: "bg-lime text-plum",
  lavender: "bg-lavender/45 text-plum",
  grey: "bg-surface-container-highest text-on-surface-variant",
  rose: "bg-rose-soft text-rose",
};

export function Chip({ tone = "neutral", children, icon: IconC }: { tone?: Tone; children: ReactNode; icon?: Icon }) {
  return (
    <span className={`inline-flex shrink-0 items-center gap-space-xs rounded-full px-2.5 py-1 text-label-sm ${CHIP_TONE[tone]}`}>
      {children}
      {IconC && <IconC size={13} strokeWidth={2} aria-hidden />}
    </span>
  );
}

/** 40px soft rounded-square icon chip (DESIGN.md "Iconography"). */
export function IconChip({ icon: IconC, tone = "neutral", size = 40 }: { icon: Icon; tone?: Tone; size?: number }) {
  const bg: Record<Tone, string> = {
    neutral: "bg-surface-container-low text-plum",
    lime: "bg-lime text-plum",
    lavender: "bg-lavender/45 text-plum",
    grey: "bg-surface-container-high text-on-surface-variant",
    rose: "bg-rose-soft text-rose",
  };
  return (
    <span
      className={`flex shrink-0 items-center justify-center rounded-md ${bg[tone]}`}
      style={{ width: size, height: size }}
      aria-hidden
    >
      <IconC size={Math.round(size / 2)} strokeWidth={1.5} />
    </span>
  );
}

export function Spinner({ size = 18 }: { size?: number }) {
  return <LoaderCircle size={size} strokeWidth={2} className="animate-spin" aria-hidden />;
}

type BannerTone = "info" | "error" | "success";
const BANNER_TONE: Record<BannerTone, { box: string; chip: Tone }> = {
  info: { box: "bg-surface-container-lowest", chip: "lavender" },
  error: { box: "bg-surface-container-lowest", chip: "rose" },
  success: { box: "bg-surface-container-lowest", chip: "lime" },
};

/** Inline status banner: icon chip, title, body and an optional action. */
export function Banner({
  tone = "info",
  icon,
  title,
  children,
  action,
}: {
  tone?: BannerTone;
  icon: Icon;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  const t = BANNER_TONE[tone];
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={`flex items-start gap-space-md rounded-lg p-space-md shadow-card ${t.box}`}
    >
      <IconChip icon={icon} tone={t.chip} />
      <div className="min-w-0 flex-1 pt-0.5">
        <p className="text-label-lg text-on-surface">{title}</p>
        {children && <div className="mt-0.5 text-body-md text-on-surface-variant">{children}</div>}
      </div>
      {action && <div className="shrink-0 self-center">{action}</div>}
    </div>
  );
}

/** Centred empty / edge-state block used inside cards. */
export function StateBlock({
  icon,
  tone = "neutral",
  title,
  children,
  action,
}: {
  icon: Icon;
  tone?: Tone;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center px-space-md py-space-xl text-center">
      <IconChip icon={icon} tone={tone} size={56} />
      <h3 className="mt-space-md font-display text-headline-lg text-plum">{title}</h3>
      {children && <div className="mt-space-sm max-w-sm text-body-md text-on-surface-variant">{children}</div>}
      {action && <div className="mt-space-lg flex flex-wrap justify-center gap-space-sm">{action}</div>}
    </div>
  );
}

/** "RM 20.00" with bold whole units and lighter cents (DESIGN.md "Financial Numerals"). */
export function Money({ sen, className = "", centsClass = "font-normal text-on-surface-variant" }: { sen: number; className?: string; centsClass?: string }) {
  const whole = Math.floor(sen / 100).toLocaleString("en-MY");
  const cents = String(sen % 100).padStart(2, "0");
  return (
    <span className={`tabular-nums ${className}`}>
      RM {whole}
      <span className={centsClass}>.{cents}</span>
    </span>
  );
}
