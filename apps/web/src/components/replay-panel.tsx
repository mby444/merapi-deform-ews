"use client";

import { useState } from "react";
import { SECTOR_CODES, SECTOR_INFO, type SectorCode } from "@/lib/domain";
import { formatDate, formatNumber, formatPercent } from "@/lib/format";
import type { ReplayMethod, ReplayResult } from "@/lib/replay";
import { useActor } from "./actor";

const REGIME_TITLES = {
  CRISIS_2007_2009: {
    title: "Krisis 2010 (model latih 2007–2009)",
    note: "Data validasi: ikut dipakai memilih model, jadi bukan uji independen.",
  },
  REFIT_2007_2010: {
    title: "Uji 2011–2013 (model latih ulang 2007–2010)",
    note: "Data uji yang tidak dipakai melatih maupun memilih model.",
  },
} as const;

const percent = (value: number | null) => (value === null ? "–" : formatPercent(value));

export function ReplayPanel({ initial }: { initial: ReplayResult }) {
  const { headers } = useActor();
  const [result, setResult] = useState(initial);
  const [threshold, setThreshold] = useState(initial.threshold);
  const [sector, setSector] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const methodLabel = (method: ReplayMethod) =>
    ({ ML: `Model ML (P ≥ ${formatNumber(result.threshold)})`, ARGMAX: "Model ML (argmax)", RULE: "Aturan laju < −2" })[method];

  async function run() {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/v1/backtest/replay", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers },
        body: JSON.stringify({ threshold, sectorCode: sector || undefined }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error);
      setResult(body);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Replay gagal.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-4">
      <h2 className="text-xl font-semibold">Replay evaluasi</h2>
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <label className="flex items-center gap-2">
          <span>Ambang P(inflasi)</span>
          <input type="range" min={0.1} max={0.9} step={0.05} value={threshold} onChange={(e) => setThreshold(Number(e.target.value))} />
          <span className="tabular-nums">{formatNumber(threshold)}</span>
        </label>
        <label className="flex items-center gap-2">
          <span>Sektor</span>
          <select className="rounded border border-slate-300 bg-white px-2 py-1" value={sector} onChange={(e) => setSector(e.target.value)}>
            <option value="">Semua yang bermodel</option>
            {SECTOR_CODES.filter((s) => s !== "DEL").map((s) => <option key={s} value={s}>{SECTOR_INFO[s].name}</option>)}
          </select>
        </label>
        <button type="button" onClick={run} disabled={busy} className="rounded bg-blue-700 px-3 py-1.5 font-medium text-white hover:bg-blue-800 disabled:opacity-50">
          {busy ? "Menghitung…" : "Jalankan replay"}
        </button>
        <span role="alert" className="text-red-700">{error}</span>
      </div>

      {result.regimes.map(({ regime, leadTime, metrics, episodes }) => (
        <article key={regime} className="space-y-3 rounded-lg border border-slate-200 bg-white p-4">
          <div>
            <h3 className="font-semibold">{REGIME_TITLES[regime].title}</h3>
            <p className="text-sm text-slate-600">{REGIME_TITLES[regime].note}</p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-right text-sm tabular-nums">
              <caption className="text-left font-medium">Peringatan per episode inflasi</caption>
              <thead className="text-slate-500">
                <tr>
                  <th className="text-left font-medium">Metode</th>
                  <th className="font-medium">Terdeteksi</th>
                  <th className="font-medium">Lebih awal ≥1 hari</th>
                  <th className="font-medium">Rata-rata lead (hari)</th>
                </tr>
              </thead>
              <tbody>
                {leadTime.map((row) => (
                  <tr key={row.method} className="border-t border-slate-100">
                    <td className="text-left">{methodLabel(row.method)}</td>
                    <td>{row.detected}/{row.totalEpisodes}</td>
                    <td>{row.warnedAhead}/{row.totalEpisodes}</td>
                    <td>{row.meanLeadDays === null ? "–" : formatNumber(row.meanLeadDays)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ChanceNote result={result} regime={regime} />

          <div className="overflow-x-auto">
            <table className="w-full text-right text-sm tabular-nums">
              <caption className="text-left font-medium">Per hari, kelas inflasi</caption>
              <thead className="text-slate-500">
                <tr>
                  <th className="text-left font-medium">Sektor</th>
                  <th className="text-left font-medium">Metode</th>
                  <th className="font-medium">Hari inflasi</th>
                  <th className="font-medium">Recall</th>
                  <th className="font-medium">Precision</th>
                  <th className="font-medium">Macro F1</th>
                  <th className="font-medium">Alarm palsu/tahun data</th>
                </tr>
              </thead>
              <tbody>
                {metrics.map((row) => (
                  <tr key={`${row.sectorCode}-${row.method}`} className="border-t border-slate-100">
                    <td className="text-left">{row.sectorCode}</td>
                    <td className="text-left">{methodLabel(row.method)}</td>
                    <td>{row.supportC0}</td>
                    <td>{percent(row.recallC0)}</td>
                    <td>{percent(row.precisionC0)}</td>
                    <td>{formatNumber(row.macroF1, 4)}</td>
                    <td>{formatNumber(row.falseAlarmsPerYear)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <details className="text-sm">
            <summary className="cursor-pointer text-slate-500">Daftar {episodes.length} episode</summary>
            <div className="mt-2 max-h-72 overflow-auto">
              <table className="w-full text-right tabular-nums">
                <thead className="text-slate-500">
                  <tr>
                    <th className="text-left font-medium">Sektor</th>
                    <th className="text-left font-medium">Onset</th>
                    <th className="font-medium">Hari inflasi</th>
                    <th className="font-medium">Alarm ML terbit</th>
                    <th className="font-medium">Lead ML</th>
                    <th className="font-medium">Lead aturan</th>
                  </tr>
                </thead>
                <tbody>
                  {episodes.map((e) => (
                    <tr key={`${e.sectorCode}-${e.onsetDate}`} className="border-t border-slate-100">
                      <td className="text-left">{e.sectorCode}</td>
                      <td className="text-left">
                        <a className="text-blue-700 underline" href={`/sectors/${e.sectorCode}?tanggal=${e.endDate}&rentang=30`}>
                          {formatDate(e.onsetDate)}
                        </a>
                      </td>
                      <td>{e.inflationDays}</td>
                      <td>{e.mlIssuedDate ? formatDate(e.mlIssuedDate) : "Terlewat"}</td>
                      <td>{e.mlLeadDays ?? "–"}</td>
                      <td>{e.ruleLeadDays ?? "Terlewat"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </article>
      ))}
    </section>
  );
}

/** Pembanding waktu acak hanya dihitung pipeline untuk semua sektor pada ambang 0,30. */
function ChanceNote({ result, regime }: { result: ReplayResult; regime: keyof typeof REGIME_TITLES }) {
  const rows = result.chanceBaseline.filter((r) => r.regime === regime);
  const detected = rows.find((r) => r.metric === "Episodes_Detected");
  const warned = rows.find((r) => r.metric === "Episodes_Warned_Ge1d");
  if (!detected || !warned) return null;

  const verdict = (p: number) => (p < 0.05 ? "lebih baik daripada kebetulan" : "tidak dapat dibedakan dari kebetulan");
  return (
    <div className="rounded border border-slate-200 bg-slate-50 p-3 text-sm">
      <p className="font-medium">Dibandingkan alarm berwaktu acak (semua sektor, ambang 0,30)</p>
      <p>
        Episode terdeteksi: {detected.model} vs rata-rata acak {formatNumber(detected.randomTimingMean, 1)}
        {" "}(p = {formatNumber(detected.pValue, 3)}): {verdict(detected.pValue)}.
      </p>
      <p>
        Peringatan ≥1 hari: {warned.model} vs rata-rata acak {formatNumber(warned.randomTimingMean, 1)}
        {" "}(p = {formatNumber(warned.pValue, 3)}): {verdict(warned.pValue)}.
      </p>
    </div>
  );
}
