import { Uploader } from "@/components/uploader";
import { db } from "@/server/db";

export const dynamic = "force-dynamic";

const time = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" });

export default async function IngestionPage() {
  const batches = await db().ingestionBatch.findMany({ orderBy: { uploadedAt: "desc" }, take: 10 });
  return (
    <div className="max-w-3xl space-y-6">
      <Uploader />
      <section className="overflow-x-auto rounded-lg border border-slate-200 bg-white p-4">
        <table className="w-full text-right text-sm tabular-nums">
          <caption className="text-left font-medium">Sepuluh unggahan terakhir</caption>
          <thead className="text-slate-500">
            <tr>
              <th className="text-left font-medium">Berkas</th>
              <th className="text-left font-medium">Waktu (WIB)</th>
              <th className="font-medium">Disimpan</th>
              <th className="font-medium">MRI ditolak</th>
              <th className="font-medium">Tidak sah</th>
              <th className="font-medium">Duplikat</th>
            </tr>
          </thead>
          <tbody>
            {batches.map((batch) => (
              <tr key={batch.id} className="border-t border-slate-100">
                <td className="break-all text-left">{batch.batchName}</td>
                <td className="text-left">{time.format(batch.uploadedAt)}</td>
                <td>{batch.processedRows}</td>
                <td>{batch.rejectedMriCount}</td>
                <td>{batch.invalidCount}</td>
                <td>{batch.duplicateCount}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
