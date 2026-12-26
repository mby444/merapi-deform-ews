export const SECTOR_CODES = ["BAB", "DEL", "JRA", "KAL", "SEL"] as const;
export type SectorCode = (typeof SECTOR_CODES)[number];

export const SECTOR_INFO: Readonly<Record<SectorCode, { name: string; flank: string }>> = {
  BAB: { name: "Babadan", flank: "Barat–Barat Laut" },
  DEL: { name: "Deles", flank: "Timur–Tenggara" },
  JRA: { name: "Jarakah", flank: "Utara–Barat Laut" },
  KAL: { name: "Kaliurang", flank: "Selatan" },
  SEL: { name: "Selo", flank: "Utara" },
};

const range = (prefix: string, count: number) => Array.from({ length: count }, (_, i) => `${prefix}${i + 1}`);

export const SECTOR_REFLECTORS: Readonly<Record<SectorCode, readonly string[]>> = {
  BAB: range("RB", 7),
  DEL: range("RD", 4),
  JRA: range("RJ", 2),
  KAL: range("RK", 4),
  SEL: range("RS", 2),
};

export const REFLECTOR_SECTOR: Readonly<Record<string, SectorCode>> = Object.fromEntries(
  SECTOR_CODES.flatMap((sector) => SECTOR_REFLECTORS[sector].map((reflector) => [reflector, sector] as const)),
);

export function isSectorCode(value: string): value is SectorCode {
  return (SECTOR_CODES as readonly string[]).includes(value);
}

/** Batas jarak miring yang sah (meter), sama dengan pipeline. */
export const VALID_DISTANCE_M = { min: 2000, max: 9000 } as const;
export const SLOPE_CLIP_MM_PER_DAY = 100;
export const MAX_JUMP_M = 1;

export function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export const toDate = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
export const toIso = (date: Date) => date.toISOString().slice(0, 10);

export function addDays(iso: string, days: number): string {
  const date = toDate(iso);
  date.setUTCDate(date.getUTCDate() + days);
  return toIso(date);
}
