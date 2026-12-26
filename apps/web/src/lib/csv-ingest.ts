import { isIsoDate, REFLECTOR_SECTOR, SLOPE_CLIP_MM_PER_DAY, VALID_DISTANCE_M } from "./domain";

export interface EdmRow {
  readonly line: number;
  readonly observedDate: string;
  readonly reflectorCode: string;
  readonly distanceM: number;
  readonly rateMmDay: number | null;
  readonly wasClipped: boolean;
}

export interface ParsedEdmBatch {
  readonly headerError: string | null;
  readonly rows: readonly EdmRow[];
  readonly totalRows: number;
  readonly rejectedMriCount: number;
  readonly duplicateCount: number;
  readonly invalidCount: number;
  readonly clippedCount: number;
  /** Maksimal 50 pesan pertama. */
  readonly errors: readonly string[];
}

const MAX_ERRORS = 50;

function splitCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = "";
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (quoted && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        quoted = !quoted;
      }
    } else if (ch === "," && !quoted) {
      cells.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

/** FR-01 & BR-01: header wajib date, reflector, distance (meter); opsional sector dan rate. */
export function parseEdmCsv(text: string): ParsedEdmBatch {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter((line) => line.trim().length > 0);
  const empty = {
    rows: [], totalRows: Math.max(0, lines.length - 1), rejectedMriCount: 0, duplicateCount: 0,
    invalidCount: 0, clippedCount: 0, errors: [],
  };
  if (lines.length < 2) return { ...empty, headerError: "Berkas CSV tidak memuat baris data." };

  const headers = splitCsvLine(lines[0]).map((h) => h.toLowerCase());
  const column = (...aliases: string[]) => headers.findIndex((h) => aliases.includes(h));
  const dateAt = column("date", "tanggal", "observed_date");
  const reflectorAt = column("reflector", "reflektor", "reflector_code");
  const distanceAt = column("distance", "jarak", "distance_m");
  const sectorAt = column("sector", "sektor", "sector_code");
  const rateAt = column("rate", "rate_mm_day");
  if (dateAt < 0 || reflectorAt < 0 || distanceAt < 0) {
    return { ...empty, headerError: "Header wajib: date, reflector, distance (jarak dalam meter)." };
  }

  const rows: EdmRow[] = [];
  const errors: string[] = [];
  const seen = new Set<string>();
  let rejectedMriCount = 0;
  let duplicateCount = 0;
  let invalidCount = 0;
  let clippedCount = 0;

  for (let i = 1; i < lines.length; i += 1) {
    const cells = splitCsvLine(lines[i]);
    const line = i + 1;
    const observedDate = cells[dateAt] ?? "";
    const reflectorCode = (cells[reflectorAt] ?? "").toUpperCase();
    const sector = sectorAt >= 0 ? (cells[sectorAt] ?? "").toUpperCase() : "";

    if (sector === "MRI" || reflectorCode.startsWith("RM")) {
      rejectedMriCount += 1;
      continue;
    }

    const reject = (reason: string) => {
      invalidCount += 1;
      if (errors.length < MAX_ERRORS) errors.push(`Baris ${line}: ${reason}`);
    };

    const rawDistance = cells[distanceAt] ?? "";
    const distanceM = Number(rawDistance);
    if (!isIsoDate(observedDate)) {
      reject(`tanggal "${observedDate}" bukan format YYYY-MM-DD yang sah.`);
    } else if (!(reflectorCode in REFLECTOR_SECTOR)) {
      reject(`reflektor "${reflectorCode}" tidak dikenal.`);
    } else if (sector && sector !== REFLECTOR_SECTOR[reflectorCode]) {
      reject(`sektor ${sector} tidak cocok dengan reflektor ${reflectorCode}.`);
    } else if (rawDistance === "" || !Number.isFinite(distanceM)) {
      reject("jarak kosong atau bukan angka.");
    } else if (distanceM < VALID_DISTANCE_M.min || distanceM > VALID_DISTANCE_M.max) {
      reject(`jarak ${rawDistance} di luar ${VALID_DISTANCE_M.min}–${VALID_DISTANCE_M.max} m (satuan harus meter).`);
    } else {
      const key = `${reflectorCode}|${observedDate}`;
      if (seen.has(key)) {
        duplicateCount += 1;
        continue;
      }
      seen.add(key);

      const rawRate = rateAt >= 0 ? (cells[rateAt] ?? "") : "";
      let rateMmDay = rawRate !== "" && Number.isFinite(Number(rawRate)) ? Number(rawRate) : null;
      let wasClipped = false;
      if (rateMmDay !== null && Math.abs(rateMmDay) > SLOPE_CLIP_MM_PER_DAY) {
        rateMmDay = Math.sign(rateMmDay) * SLOPE_CLIP_MM_PER_DAY;
        wasClipped = true;
        clippedCount += 1;
      }
      rows.push({ line, observedDate, reflectorCode, distanceM, rateMmDay, wasClipped });
    }
  }

  return {
    headerError: null, rows, totalRows: lines.length - 1,
    rejectedMriCount, duplicateCount, invalidCount, clippedCount, errors,
  };
}
