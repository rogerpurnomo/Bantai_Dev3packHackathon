import type { Metadata } from "next";
import type { ReactNode } from "react";
import { DM_Serif_Display, Inter } from "next/font/google";
import Providers from "@/components/Providers";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import GlobalBanners from "@/components/GlobalBanners";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const dmSerif = DM_Serif_Display({
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
  variable: "--font-dm-serif",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Bantai",
  description: "Price a sale in MYR, get paid in SOL, settle in test BTC (Solana devnet demo)",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${dmSerif.variable}`}>
      <body className="flex min-h-screen flex-col bg-canvas font-sans text-body-md text-on-surface antialiased">
        <Providers>
          <Header />
          <main className="w-full flex-1">
            <div className="mx-auto w-full max-w-page px-margin py-space-xl">
              <GlobalBanners />
              {children}
            </div>
          </main>
          <Footer />
        </Providers>
      </body>
    </html>
  );
}
