import type { PrismaClient } from "@prisma/client";
import { addDays, SECTOR_CODES, toDate, toIso, type SectorCode } from "@/lib/domain";
import { mlRequest } from "./ml-client";
import { assessSector } from "./predict";

/** Tanggal data terakhir yang tersimpan; dipakai sebagai tanggal replay baku. */
export async function latestDataDate(db: PrismaClient): Promise<string> {
  const latest = await db.edmObservation.aggregate({ _max: { observedDate: true } });
  return latest._max.observedDate ? toIso(latest._max.observedDate) : "2013-12-31";
}

/** Ringkasan satu tanggal data; tidak menulis apa pun. */
export async function getDashboard(db: PrismaClient, date: string) {
  const targetDate = toDate(addDays(date, 1));
  const [sectors, alerts, openCount] = await Promise.all([
    Promise.all(SECTOR_CODES.map((code) => assessSector(db, code, date))),
    db.alertEvent.findMany({
      where: { prediction: { targetDate } },
      select: { id: true, status: true, severity: true, sector: { select: { code: true } } },
    }),
    db.alertEvent.count({ where: { status: { in: ["GENERATED", "UNDER_REVIEW"] } } }),
  ]);
  return {
    openCount,
    sectors: sectors.map((assessment, i) => ({
      code: SECTOR_CODES[i],
      assessment,
      alert: alerts.find((a) => a.sector.code === SECTOR_CODES[i]) ?? null,
    })),
  };
}

export interface SeriesPoint {
  originDate: string;
  targetDate: string;
  currentSlope: number | null;
  activeReflectorCount: number;
  regime: string | null;
  pInflation: number | null;
}

/** Deret harian sampai tanggal data t; pengukuran sesudah t tidak pernah dibaca (BR-02). */
export async function getSectorSeries(db: PrismaClient, sector: SectorCode, endDate: string, days: number) {
  const fromDate = addDays(endDate, 1 - days);
  const reflectors = await db.reflector.findMany({
    where: { sector: { code: sector } },
    select: {
      code: true,
      observations: {
        where: { observedDate: { gte: toDate(addDays(fromDate, -6)), lte: toDate(endDate) } },
        select: { observedDate: true, distanceM: true },
        orderBy: { observedDate: "asc" },
      },
    },
    orderBy: { code: "asc" },
  });
  const history = reflectors.map((r) => ({
    reflectorCode: r.code,
    observations: r.observations.map((o) => ({ date: toIso(o.observedDate), distanceM: o.distanceM })),
  }));
  const points = await mlRequest<SeriesPoint[]>(`/api/v1/predict/series/${sector}`, {
    fromDate,
    toDate: endDate,
    reflectors: history,
  });

  const dates = points.map((p) => p.originDate);
  const changes = history.map(({ reflectorCode, observations }) => {
    const byDate = new Map(observations.map((o) => [o.date, o.distanceM]));
    const first = dates.map((d) => byDate.get(d)).find((v) => v !== undefined);
    return {
      reflectorCode,
      changeMm: dates.map((d) => {
        const value = byDate.get(d);
        return value === undefined || first === undefined ? null : (value - first) * 1000;
      }),
    };
  });
  return { dates, points, changes };
}
