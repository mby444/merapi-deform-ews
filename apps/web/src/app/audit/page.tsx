import Link from "next/link";
import { AUDIT_ACTIONS, auditQuerySchema } from "@/lib/contracts";
import { listAuditLogs } from "@/server/audit";
import { db } from "@/server/db";

export const dynamic = "force-dynamic";

const time = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "medium", timeZone: "Asia/Jakarta" });
const ACTION_LABELS: Record<(typeof AUDIT_ACTIONS)[number], string> = {
  DATASET_VALIDATED: "Periksa berkas",
  DATASET_INGESTED: "Simpan data",
  PREDICTION_EXECUTED: "Prediksi",
  ALERT_REVIEWED: "Tinjau tiket",
  BACKTEST_REPLAYED: "Replay",
  REPORT_EXPORTED: "Ekspor",
};

export default async function AuditPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const raw = await searchParams;
  const parsed = auditQuerySchema.safeParse(Object.fromEntries(Object.entries(raw).filter(([, v]) => v !== "")));
  const query = parsed.success ? parsed.data : auditQuerySchema.parse({});
  const { logs, total, page, pageSize } = await listAuditLogs(db(), query);
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const link = (target: number) =>
    `/audit?${new URLSearchParams({ ...(query.action && { action: query.action }), page: String(target) })}`;

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Jejak audit</h1>
      <form method="get" className="flex flex-wrap items-end gap-2 text-sm">
        <label className="flex flex-col gap-1">
          <span className="text-slate-500">Aksi</span>
          <select name="action" defaultValue={query.action ?? ""} className="rounded border border-slate-300 bg-white px-2 py-1">
            <option value="">Semua</option>
            {AUDIT_ACTIONS.map((a) => <option key={a} value={a}>{ACTION_LABELS[a]}</option>)}
          </select>
        </label>
        <button type="submit" className="rounded border border-slate-300 bg-white px-3 py-1.5 hover:bg-slate-100">Saring</button>
        <span className="text-slate-600">{total} catatan, tidak dapat diubah atau dihapus</span>
      </form>
      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white p-4">
        <table className="w-full text-left text-sm">
          <thead className="text-slate-500">
            <tr>
              <th className="font-medium">Waktu (WIB)</th>
              <th className="font-medium">Aksi</th>
              <th className="font-medium">Pelaku</th>
              <th className="font-medium">Rincian</th>
            </tr>
          </thead>
          <tbody>
            {logs.map((log) => (
              <tr key={log.id} className="border-t border-slate-100 align-top">
                <td className="whitespace-nowrap">{time.format(log.createdAt)}</td>
                <td>{ACTION_LABELS[log.action as keyof typeof ACTION_LABELS] ?? log.action}</td>
                <td>{log.actorName} <span className="text-xs text-slate-500">({log.actorRole})</span></td>
                <td className="break-all font-mono text-xs text-slate-600">{JSON.stringify(log.payload)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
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
