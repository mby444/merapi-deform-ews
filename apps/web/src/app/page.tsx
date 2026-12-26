import Link from "next/link";
import { DateForm } from "@/components/date-form";
import { RunButton } from "@/components/run-button";
import { addDays, SECTOR_INFO } from "@/lib/domain";
import { formatDate, formatNumber, formatPercent, replayDate, SEVERITY_LABELS, slopeClass, STATUS_LABELS } from "@/lib/format";
import { getDashboard, latestDataDate } from "@/server/dashboard";
import { db } from "@/server/db";

export const dynamic = "force-dynamic";

const NO_PROBABILITY: Record<string, string> = {
  NO_MODEL: "Belum ada model untuk sektor ini",
  OUT_OF_REGIME: "Tanggal di luar rezim model (data latih)",
  NO_DATA: "Tidak dihitung",
};

const REGIME_SHORT = { CRISIS_2007_2009: "Latih 2007–2009", REFIT_2007_2010: "Latih 2007–2010" } as const;

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const date = replayDate((await searchParams).tanggal, await latestDataDate(db()));
  const { sectors, openCount } = await getDashboard(db(), date);

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Dasbor sektor</h1>
          <p className="text-sm text-slate-600">
            Data sampai {formatDate(date)}; prakiraan untuk {formatDate(addDays(date, 1))}.
          </p>
        </div>
        <DateForm date={date} />
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <RunButton date={date} />
        <Link href="/alerts" className="text-sm text-blue-700 underline">
          {openCount} tiket menunggu peninjauan
        </Link>
      </div>

      <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {sectors.map(({ code, assessment, alert }) => {
          const { currentSlope, probabilities, trigger } = assessment;
          return (
            <li key={code} className="rounded-lg border border-slate-200 bg-white p-4">
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="font-semibold">
                  <Link href={`/sectors/${code}?tanggal=${date}`} className="hover:underline">
                    {SECTOR_INFO[code].name} ({code})
                  </Link>
                </h2>
                <span className="text-xs text-slate-500">{SECTOR_INFO[code].flank}</span>
              </div>

              {currentSlope === null ? (
                <p className="mt-3 rounded bg-slate-100 px-2 py-3 text-center font-medium text-slate-600">
                  DATA TIDAK CUKUP
                </p>
              ) : (
                <>
                  <p className="mt-3 text-3xl font-semibold tabular-nums">
                    {formatNumber(currentSlope)} <span className="text-sm font-normal text-slate-500">mm/hari</span>
                  </p>
                  <p className="text-sm">
                    Laju 7 hari: <strong>{slopeClass(currentSlope)}</strong>
                    {trigger?.ruleTriggered && <span className="text-red-700"> ▲ melewati ambang peringatan</span>}
                  </p>
                </>
              )}

              <dl className="mt-3 space-y-1 border-t border-slate-100 pt-3 text-sm">
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">P(inflasi) esok hari</dt>
                  <dd className="text-right tabular-nums">
                    {probabilities ? formatPercent(probabilities.pInflation) : NO_PROBABILITY[assessment.mlStatus]}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Rezim model</dt>
                  <dd>{assessment.regime ? REGIME_SHORT[assessment.regime] : "–"}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Reflektor aktif</dt>
                  <dd>{assessment.activeReflectorCount} dari {assessment.reflectorSlopes.length}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Tiket tanggal ini</dt>
                  <dd className="text-right">
                    {alert ? (
                      <Link href={`/alerts?tiket=${alert.id}`} className="text-blue-700 underline">
                        {SEVERITY_LABELS[alert.severity]} · {STATUS_LABELS[alert.status]}
                      </Link>
                    ) : trigger?.fires ? "Belum diterbitkan" : "Tidak ada"}
                  </dd>
                </div>
              </dl>
            </li>
          );
        })}
      </ul>
    </>
  );
}
