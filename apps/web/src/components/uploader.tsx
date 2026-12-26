"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useActor } from "@/components/actor";

interface Report {
  totalRows: number;
  validRows: number;
  newRows: number;
  rejectedMriCount: number;
  invalidCount: number;
  duplicateCount: number;
  clippedCount: number;
  errors: string[];
  warnings: string[];
  isValid: boolean;
}

export function Uploader() {
  const actor = useActor();
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [report, setReport] = useState<Report | null>(null);
  const [saved, setSaved] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const allowed = actor.role === "ADMIN_LAB_SE";

  async function send(endpoint: "validate" | "ingest") {
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch(`/api/v1/datasets/${endpoint}`, { method: "POST", headers: actor.headers, body: form });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error);
      if (endpoint === "validate") setReport(body);
      else {
        setSaved(body.processedRows);
        router.refresh();
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unggah gagal.");
    } finally {
      setBusy(false);
    }
  }

  const counts: [string, number][] = report
    ? [
        ["Baris pada berkas", report.totalRows],
        ["Baris valid", report.validRows],
        ["Baris baru", report.newRows],
        ["Duplikat (dilewati)", report.duplicateCount],
        ["Sektor MRI (ditolak)", report.rejectedMriCount],
        ["Tidak sah (ditolak)", report.invalidCount],
        ["Laju dipotong ±100", report.clippedCount],
      ]
    : [];

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Unggah data EDM</h1>
      <p className="text-sm text-slate-600">
        CSV dengan kolom <code>date</code> (YYYY-MM-DD), <code>reflector</code> (mis. RS1) dan <code>distance</code>{" "}
        (meter). Maksimal 10 MB. Periksa dahulu, lalu simpan.
      </p>
      {!allowed && (
        <p className="rounded border border-slate-300 bg-white p-3 text-sm">
          Unggah dilakukan oleh peran Admin Lab SE (ganti di kanan atas).
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <input
          type="file"
          accept=".csv,text/csv"
          aria-label="Berkas CSV"
          disabled={!allowed}
          onChange={(e) => {
            setFile(e.target.files?.[0] ?? null);
            setReport(null);
            setSaved(null);
            setError("");
          }}
        />
        <button
          type="button"
          disabled={!allowed || !file || busy}
          onClick={() => send("validate")}
          className="rounded border border-slate-300 bg-white px-3 py-1.5 font-medium hover:bg-slate-100 disabled:opacity-50"
        >
          Periksa
        </button>
        <button
          type="button"
          disabled={!allowed || !report?.isValid || saved !== null || busy}
          onClick={() => send("ingest")}
          className="rounded bg-blue-700 px-3 py-1.5 font-medium text-white hover:bg-blue-800 disabled:opacity-50"
        >
          Simpan
        </button>
      </div>
      <p role="alert" className="text-sm text-red-700">{error}</p>

      {report && (
        <section className="rounded-lg border border-slate-200 bg-white p-4 text-sm">
          <h2 className="font-semibold">Hasil pemeriksaan</h2>
          <dl className="mt-2 grid grid-cols-2 gap-x-6 gap-y-1">
            {counts.map(([label, value]) => (
              <div key={label} className="flex justify-between">
                <dt className="text-slate-500">{label}</dt>
                <dd className="tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
          {[...report.errors.slice(0, 10), ...report.warnings.slice(0, 10)].map((text) => (
            <p key={text} className="mt-1 text-amber-800">⚠ {text}</p>
          ))}
          {!report.isValid && <p className="mt-2 font-medium">Tidak ada baris baru untuk disimpan.</p>}
        </section>
      )}
      {saved !== null && (
        <p role="status" className="rounded border border-slate-300 bg-white p-3 text-sm">
          {saved} pengukuran disimpan. <Link href="/" className="text-blue-700 underline">Buka dasbor</Link> untuk
          menjalankan prediksi.
        </p>
      )}
    </div>
  );
}
