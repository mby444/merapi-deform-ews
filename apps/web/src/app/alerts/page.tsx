import Link from "next/link";
import { ReviewForm } from "@/components/review-form";
import { ALERT_STATUSES, type AlertStatus } from "@/lib/alerts";
import { alertsQuerySchema } from "@/lib/contracts";
import { SECTOR_CODES, SECTOR_INFO, type SectorCode } from "@/lib/domain";
import { formatDate, formatNumber, formatPercent, SEVERITY_LABELS, STATUS_LABELS, TRIGGER_LABELS } from "@/lib/format";
import { listAlerts } from "@/server/alerts";
import { db } from "@/server/db";

export const dynamic = "force-dynamic";

export default async function AlertsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const raw = await searchParams;
  const parsed = alertsQuerySchema.safeParse(
    Object.fromEntries(Object.entries(raw).filter(([, value]) => value !== "")),
  );
  const query = parsed.success ? parsed.data : alertsQuerySchema.parse({});
  const { data, total, page, pageSize } = await listAlerts(db(), query);
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const link = (target: number) =>
    `/alerts?${new URLSearchParams({
      ...(query.status && { status: query.status }),
      ...(query.sectorCode && { sectorCode: query.sectorCode }),
      page: String(target),
    })}`;
  const select = "rounded border border-slate-300 bg-white px-2 py-1";

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Tiket peringatan</h1>
      <form method="get" className="flex flex-wrap items-end gap-2 text-sm">
        <label className="flex flex-col gap-1">
          <span className="text-slate-500">Status</span>
          <select name="status" defaultValue={query.status ?? ""} className={select}>
            <option value="">Semua</option>
            {ALERT_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-slate-500">Sektor</span>
          <select name="sectorCode" defaultValue={query.sectorCode ?? ""} className={select}>
            <option value="">Semua</option>
            {SECTOR_CODES.map((s) => <option key={s} value={s}>{SECTOR_INFO[s].name}</option>)}
          </select>
        </label>
        <button type="submit" className="rounded border border-slate-300 bg-white px-3 py-1.5 hover:bg-slate-100">Saring</button>
        <span className="text-slate-600">{total} tiket</span>
      </form>

      {data.length === 0 && (
        <p className="rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-600">
          Belum ada tiket. Jalankan prediksi operasional dari dasbor.
        </p>
      )}

      <ul className="space-y-3">
        {data.map((alert) => (
          <li
            key={alert.alertId}
            className={`rounded-lg border bg-white p-4 ${raw.tiket === alert.alertId ? "border-blue-600" : "border-slate-200"}`}
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-semibold">
                <Link href={`/sectors/${alert.sectorCode}?tanggal=${alert.originDate}`} className="hover:underline">
                  {SECTOR_INFO[alert.sectorCode as SectorCode].name} ({alert.sectorCode})
                </Link>{" "}
                · {formatDate(alert.targetDate)}
              </h2>
              <p className="text-sm">
                Tingkat <strong>{SEVERITY_LABELS[alert.severity]}</strong> · <strong>{STATUS_LABELS[alert.status]}</strong>
              </p>
            </div>
            <p className="mt-1 text-sm text-slate-600">
              Data {formatDate(alert.originDate)}: laju {formatNumber(alert.currentSlope)} mm/hari,{" "}
              {alert.activeReflectorCount} reflektor aktif.{" "}
              {alert.pInflation === null ? "Tanpa probabilitas model." : `P(inflasi) ${formatPercent(alert.pInflation)}.`}{" "}
              Pemicu: {TRIGGER_LABELS[alert.triggerSource]}.
            </p>
            {alert.history.length > 0 && (
              <ol className="mt-3 space-y-1 border-l-2 border-slate-200 pl-3 text-sm">
                {alert.history.map((log) => (
                  <li key={log.id}>
                    <span className="font-medium">{STATUS_LABELS[log.fromStatus]} → {STATUS_LABELS[log.toStatus]}</span>{" "}
                    oleh {log.reviewerName}: {log.rationale}
                  </li>
                ))}
              </ol>
            )}
            <div className="mt-3">
              <ReviewForm alertId={alert.alertId} status={alert.status as AlertStatus} />
            </div>
          </li>
        ))}
      </ul>

      {pages > 1 && (
        <nav aria-label="Halaman" className="flex items-center gap-3 text-sm">
          {page > 1 && <Link href={link(page - 1)} className="text-blue-700 underline">Sebelumnya</Link>}
          <span>Halaman {page} dari {pages}</span>
          {page < pages && <Link href={link(page + 1)} className="text-blue-700 underline">Berikutnya</Link>}
        </nav>
      )}
    </div>
  );
}
