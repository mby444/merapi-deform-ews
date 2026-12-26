import Link from "next/link";
import { notFound } from "next/navigation";
import { DateForm } from "@/components/date-form";
import { ProbabilityPanel } from "@/components/probability-panel";
import { TimeChart } from "@/components/time-chart";
import { isSectorCode, SECTOR_INFO } from "@/lib/domain";
import { serverEnv } from "@/lib/env";
import { formatDate, replayDate } from "@/lib/format";
import { getSectorSeries, latestDataDate } from "@/server/dashboard";
import { db } from "@/server/db";

export const dynamic = "force-dynamic";

const RANGES = [30, 90, 365];
/** Urutan warna kategorikal tetap mengikuti nomor reflektor. */
const COLORS = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2"];

export default async function SectorPage({
  params,
  searchParams,
}: {
  params: Promise<{ code: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const code = (await params).code.toUpperCase();
  if (!isSectorCode(code)) notFound();
  const query = await searchParams;
  const date = replayDate(query.tanggal, await latestDataDate(db()));
  const range = RANGES.includes(Number(query.rentang)) ? Number(query.rentang) : 90;
  const env = serverEnv();
  const { dates, points, changes } = await getSectorSeries(db(), code, date, range);
  const probabilities = points.map((p) => p.pInflation);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">{SECTOR_INFO[code].name} ({code})</h1>
          <p className="text-sm text-slate-600">
            Lereng {SECTOR_INFO[code].flank}. {range} hari sampai {formatDate(date)}.
          </p>
        </div>
        <DateForm date={date} extra={{ rentang: String(range) }} />
      </div>
      <nav aria-label="Rentang waktu" className="flex gap-2 text-sm">
        {RANGES.map((value) => (
          <Link
            key={value}
            href={`/sectors/${code}?tanggal=${date}&rentang=${value}`}
            aria-current={value === range ? "page" : undefined}
            className={`rounded border px-3 py-1 ${value === range ? "border-slate-900 bg-slate-900 text-white" : "border-slate-300 bg-white"}`}
          >
            {value} hari
          </Link>
        ))}
      </nav>

      <TimeChart
        title="Laju rata-rata sektor, jendela 7 hari"
        unit="mm/hari"
        dates={dates}
        series={[{ name: "Laju", color: "#257de0", values: points.map((p) => p.currentSlope) }]}
        references={[
          { value: env.SLOPE_ALERT_MM_PER_DAY, label: "Ambang peringatan (inflasi)" },
          { value: 2, label: "Batas deflasi +2" },
        ]}
      />
      {probabilities.some((v) => v !== null) ? (
        <ProbabilityPanel dates={dates} values={probabilities} operational={env.DEFAULT_ALERT_THRESHOLD} />
      ) : (
        <p className="rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-600">
          {code === "DEL"
            ? "Sektor Deles belum memiliki model: datanya tidak cukup untuk validasi dan uji."
            : "Tidak ada probabilitas pada rentang ini (data tidak cukup atau masih di dalam data latih model)."}
        </p>
      )}
      <TimeChart
        title="Perubahan jarak miring sejak pengukuran pertama pada rentang"
        unit="mm"
        digits={1}
        dates={dates}
        series={changes.map((c, i) => ({ name: c.reflectorCode, color: COLORS[i], values: c.changeMm }))}
      />
      <p className="text-xs text-slate-500">
        Jarak memendek (nilai turun) berarti inflasi. Garis hanya menyambung hari berurutan yang terukur; celah tidak diisi.
      </p>
    </div>
  );
}
