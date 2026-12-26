"use client";

import { useState } from "react";
import { useActor } from "./actor";

const TYPES = [
  ["predictions", "Prediksi"],
  ["evaluations", "Evaluasi model"],
  ["alerts", "Tiket peringatan"],
] as const;

export function ExportButtons() {
  const { headers } = useActor();
  const [error, setError] = useState("");

  async function download(type: string, format: "csv" | "json") {
    setError("");
    try {
      const res = await fetch(`/api/v1/reports/export?type=${type}&format=${format}`, { headers });
      if (!res.ok) throw new Error((await res.json()).error);
      const url = URL.createObjectURL(await res.blob());
      const anchor = Object.assign(document.createElement("a"), { href: url, download: `merapideform_${type}.${format}` });
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Ekspor gagal.");
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
      {TYPES.map(([type, label]) => (
        <span key={type} className="flex items-center gap-1">
          <span className="mr-1 text-slate-600">{label}</span>
          {(["csv", "json"] as const).map((format) => (
            <button
              key={format}
              type="button"
              onClick={() => download(type, format)}
              className="rounded border border-slate-300 bg-white px-2 py-1 uppercase hover:bg-slate-100"
            >
              {format}
            </button>
          ))}
        </span>
      ))}
      <a href="/docs" className="text-blue-700 underline">Dokumentasi API</a>
      <span role="alert" className="text-red-700">{error}</span>
    </div>
  );
}
