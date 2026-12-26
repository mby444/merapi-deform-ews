import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import { RoleSwitcher } from "@/components/actor";
import { Nav } from "@/components/nav";
import "./globals.css";

export const metadata: Metadata = {
  title: "MerapiDeform EWS",
  description: "Pendukung keputusan deformasi Gunung Merapi dari data EDM (replay 2007–2013).",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="id">
      <body className="bg-slate-50 text-slate-900 antialiased">
        <header className="border-b border-slate-200 bg-white">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
            <div className="flex flex-wrap items-center gap-4">
              <span className="font-semibold">MerapiDeform EWS</span>
              <Suspense>
                <Nav />
              </Suspense>
            </div>
            <RoleSwitcher />
          </div>
        </header>
        <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
        <footer className="mx-auto max-w-6xl px-4 pb-8 text-xs text-slate-500">
          Purwarupa riset, replay data historis. Keluaran adalah bahan pertimbangan, bukan penetapan status
          aktivitas; keputusan tetap pada analis BPPTKG.
        </footer>
      </body>
    </html>
  );
}
