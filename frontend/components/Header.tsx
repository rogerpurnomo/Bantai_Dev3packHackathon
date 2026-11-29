"use client";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import { Copy, ExternalLink, LogOut, User } from "lucide-react";
import { clusterLabel, explorerAddressUrl, shortKey } from "@/lib/format";
import { useBackendInfo } from "./Providers";

const NAV = [
  { href: "/", label: "Overview", match: (p: string) => p === "/" },
  { href: "/transactions", label: "Transactions", match: (p: string) => p.startsWith("/transactions") },
  { href: "/qr", label: "QR Pay", match: (p: string) => p.startsWith("/qr") || p.startsWith("/checkout") },
];

export default function Header() {
  const pathname = usePathname() ?? "/";
  const { cluster } = useBackendInfo();
  return (
    <header className="sticky top-0 z-40 w-full bg-canvas/80 shadow-header backdrop-blur-xl">
      <div className="mx-auto flex h-16 w-full max-w-page items-center justify-between gap-gutter px-margin">
        <div className="flex items-center gap-space-sm">
          <Link href="/" className="flex items-center gap-space-sm font-display text-headline-lg tracking-tight text-plum">
            <Image src="/bantai-icon.svg" alt="" width={30} height={30} className="h-[30px] w-[30px]" priority unoptimized />
            Bantai
          </Link>
          <span className="inline-flex items-center rounded-full bg-surface-container-high px-space-sm py-space-xs text-label-sm text-on-surface-variant">
            Solana {clusterLabel(cluster)}
          </span>
        </div>
        <nav className="flex items-center gap-space-lg" aria-label="Main">
          {NAV.map((n) => {
            const active = n.match(pathname);
            return (
              <Link
                key={n.href}
                href={n.href}
                aria-current={active ? "page" : undefined}
                className={`text-label-lg transition-colors ${active ? "text-primary" : "font-medium text-on-surface-variant hover:text-on-surface"}`}
              >
                {n.label}
              </Link>
            );
          })}
        </nav>
        <WalletControls cluster={cluster} />
      </div>
    </header>
  );
}

function WalletControls({ cluster }: { cluster: string | null }) {
  const { publicKey, connecting, disconnect } = useWallet();
  const { setVisible } = useWalletModal();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const address = publicKey?.toBase58() ?? null;

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const toggle = () => (address ? setOpen((o) => !o) : setVisible(true));
  const copy = async () => {
    if (!address) return;
    try {
      await navigator.clipboard.writeText(address);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div ref={ref} className="relative flex items-center gap-space-sm">
      <button
        type="button"
        onClick={toggle}
        className="rounded-full bg-primary-container px-space-md py-space-sm text-label-lg text-on-primary transition-colors hover:bg-primary cursor-pointer"
      >
        {address ? shortKey(address) : connecting ? "Connecting…" : "Connect wallet"}
      </button>
      <button
        type="button"
        onClick={toggle}
        aria-label="Wallet menu"
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-on-primary cursor-pointer"
      >
        <User size={18} strokeWidth={1.75} aria-hidden />
      </button>
      {open && address && (
        <div role="menu" className="absolute right-0 top-12 w-64 rounded-lg bg-surface-container-lowest p-space-sm shadow-overlay">
          <div className="px-space-sm pb-space-sm pt-space-xs">
            <p className="text-label-sm uppercase tracking-widest text-on-surface-variant">Connected wallet</p>
            <p className="mt-1 break-all text-label-md text-on-surface tabular-nums">{address}</p>
          </div>
          <div className="my-1 h-px bg-surface-container" />
          <MenuItem icon={<Copy size={16} strokeWidth={1.75} />} onClick={copy}>
            {copied ? "Address copied" : "Copy address"}
          </MenuItem>
          <a
            role="menuitem"
            href={explorerAddressUrl(address, cluster)}
            target="_blank"
            rel="noreferrer"
            onClick={() => setOpen(false)}
            className="flex w-full items-center gap-space-sm rounded-md px-space-sm py-2 text-label-lg text-on-surface hover:bg-surface-container-low"
          >
            <ExternalLink size={16} strokeWidth={1.75} aria-hidden />
            View on Solana Explorer
          </a>
          <MenuItem
            icon={<LogOut size={16} strokeWidth={1.75} />}
            onClick={() => {
              setOpen(false);
              void disconnect();
            }}
            danger
          >
            Disconnect
          </MenuItem>
        </div>
      )}
    </div>
  );
}

function MenuItem({ icon, children, onClick, danger }: { icon: ReactNode; children: ReactNode; onClick: () => void; danger?: boolean }) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      className={`flex w-full items-center gap-space-sm rounded-md px-space-sm py-2 text-left text-label-lg hover:bg-surface-container-low cursor-pointer ${danger ? "text-rose" : "text-on-surface"}`}
    >
      <span aria-hidden>{icon}</span>
      {children}
    </button>
  );
}
