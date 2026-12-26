"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useActor } from "./actor";

export function RunButton({ date }: { date: string }) {
  const router = useRouter();
  const { headers } = useActor();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [refreshing, startTransition] = useTransition();

  async function run() {
    setBusy(true);
    setMessage("");
    try {
      const res = await fetch("/api/v1/predict/run", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers },
        body: JSON.stringify({ originDate: date }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error);
      const created = body.results.filter((r: { alertCreated: boolean }) => r.alertCreated).length;
      setMessage(created > 0 ? `${created} tiket baru diterbitkan.` : "Selesai. Tidak ada tiket baru.");
      startTransition(() => router.refresh());
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Prediksi gagal.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        onClick={run}
        disabled={busy || refreshing}
        className="rounded bg-blue-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-50"
      >
        {busy ? "Memproses…" : "Jalankan prediksi operasional"}
      </button>
      <span role="status" className="text-sm text-slate-600">{message}</span>
    </div>
  );
}
