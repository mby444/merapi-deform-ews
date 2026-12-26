"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";

const LINKS = [
  ["/", "Dasbor"],
  ["/alerts", "Peringatan"],
  ["/ingestion", "Unggah data"],
  ["/models", "Model"],
  ["/audit", "Audit"],
] as const;

export function Nav() {
  const path = usePathname();
  const date = useSearchParams().get("tanggal");
  return (
    <nav className="flex gap-1 text-sm">
      {LINKS.map(([href, label]) => (
        <Link
          key={href}
          href={date ? `${href}?tanggal=${date}` : href}
          aria-current={path === href ? "page" : undefined}
          className={`rounded px-3 py-1.5 ${path === href ? "bg-slate-900 text-white" : "text-slate-700 hover:bg-slate-200"}`}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
