"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ALLOWED_TRANSITIONS, type AlertStatus } from "@/lib/alerts";
import { useActor } from "./actor";

function actionLabel(from: AlertStatus, to: AlertStatus): string {
  if (to === "UNDER_REVIEW") return from === "DISMISSED" ? "Tinjau ulang" : "Mulai tinjau";
  return { CONFIRMED: "Konfirmasi", DISMISSED: "Tolak", ARCHIVED: "Arsipkan", GENERATED: "" }[to];
}

export function ReviewForm({ alertId, status }: { alertId: string; status: AlertStatus }) {
  const router = useRouter();
  const actor = useActor();
  const [rationale, setRationale] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const targets = ALLOWED_TRANSITIONS[status];
  if (targets.length === 0) return <p className="text-sm text-slate-500">Tiket sudah diarsipkan.</p>;
  if (actor.role !== "ANALIS_BPPTKG") {
    return <p className="text-sm text-slate-500">Peninjauan dilakukan oleh peran Analis BPPTKG (ganti di kanan atas).</p>;
  }

  async function submit(toStatus: AlertStatus) {
    if (actor.name.trim().length < 2) return setError("Isi nama Anda di kanan atas.");
    if (rationale.trim().length < 10) return setError("Alasan teknis minimal 10 karakter.");
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/v1/alerts/${alertId}/review`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fromStatus: status,
          toStatus,
          reviewerName: actor.name.trim(),
          reviewerRole: actor.role,
          rationale,
        }),
      });
      const body = await res.json();
      if (!res.ok) setError(body.error);
      else setRationale("");
      router.refresh();
    } catch {
      setError("Tidak dapat menghubungi server.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      <label className="block text-sm">
        <span className="text-slate-600">Alasan teknis</span>
        <textarea
          className="mt-1 w-full rounded border border-slate-300 bg-white p-2"
          rows={2}
          maxLength={1000}
          value={rationale}
          onChange={(e) => setRationale(e.target.value)}
        />
      </label>
      <div className="flex flex-wrap items-center gap-2">
        {targets.map((to) => (
          <button
            key={to}
            type="button"
            disabled={busy}
            onClick={() => submit(to)}
            className="rounded border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium hover:bg-slate-100 disabled:opacity-50"
          >
            {actionLabel(status, to)}
          </button>
        ))}
        <span role="alert" className="text-sm text-red-700">{error}</span>
      </div>
    </div>
  );
}
