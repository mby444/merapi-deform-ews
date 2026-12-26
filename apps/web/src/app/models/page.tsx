import { ReplayPanel } from "@/components/replay-panel";
import { SECTOR_INFO } from "@/lib/domain";
import { formatNumber, formatPercent } from "@/lib/format";
import type { ReplayResult } from "@/lib/replay";
import { db } from "@/server/db";
import { mlRequest } from "@/server/ml-client";
import { modelRegistry } from "@/server/registry";

export const dynamic = "force-dynamic";

const ALGORITHMS: Record<string, string> = { XGBOOST: "XGBoost", RF: "Random Forest", SVM_RBF: "SVM (RBF)" };
const value = (v: number | null, format: (x: number) => string) => (v === null ? "–" : format(v));

export default async function ModelsPage() {
  const [registry, replay] = await Promise.all([
    modelRegistry(db()),
    mlRequest<ReplayResult>("/api/v1/backtest/replay", { threshold: 0.3 }, 60_000),
  ]);

  return (
    <div className="space-y-6">
      <section className="space-y-3">
        <h1 className="text-2xl font-semibold">Model dan evaluasi</h1>
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white p-4">
          <table className="w-full text-right text-sm tabular-nums">
            <caption className="text-left font-medium">Registri model</caption>
            <thead className="text-slate-500">
              <tr>
                <th className="text-left font-medium">Sektor</th>
                <th className="text-left font-medium">Latih sampai</th>
                <th className="text-left font-medium">Algoritme</th>
                <th className="font-medium">Fitur</th>
                <th className="font-medium">Hari inflasi (evaluasi)</th>
                <th className="font-medium">Macro F1</th>
                <th className="font-medium">Recall</th>
                <th className="font-medium">Precision</th>
                <th className="font-medium">Brier</th>
              </tr>
            </thead>
            <tbody>
              {registry.map((sector) =>
                sector.bundles.length === 0 ? (
                  <tr key={sector.sectorCode} className="border-t border-slate-100">
                    <td className="text-left">{SECTOR_INFO[sector.sectorCode].name}</td>
                    <td colSpan={8} className="text-left text-slate-500">
                      Belum ada model: {sector.trainSamples} sampel latih, {sector.valSamples} validasi, {sector.testSamples} uji.
                    </td>
                  </tr>
                ) : (
                  sector.bundles.map((bundle) => (
                    <tr key={`${sector.sectorCode}-${bundle.regime}`} className="border-t border-slate-100">
                      <td className="text-left">{SECTOR_INFO[sector.sectorCode].name}</td>
                      <td className="text-left">{bundle.trainedUntil.slice(0, 4)}{bundle.isActive ? " (aktif)" : ""}</td>
                      <td className="text-left" title={JSON.stringify(bundle.hyperparameters)}>{ALGORITHMS[bundle.algorithm]}</td>
                      <td>{bundle.keptFeatures}/{bundle.candidateFeatures}</td>
                      <td>{bundle.supportC0}</td>
                      <td>{value(bundle.macroF1, (x) => formatNumber(x, 4))}</td>
                      <td>{value(bundle.recallC0, formatPercent)}</td>
                      <td>{value(bundle.precisionC0, formatPercent)}</td>
                      <td>{value(bundle.brierScore, (x) => formatNumber(x, 4))}</td>
                    </tr>
                  ))
                ),
              )}
            </tbody>
          </table>
        </div>
      </section>
      <ReplayPanel initial={replay} />
    </div>
  );
}
