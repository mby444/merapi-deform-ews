import { describe, expect, it } from "vitest";
import { parseEdmCsv } from "@/lib/csv-ingest";

describe("parseEdmCsv", () => {
  it("TC-01: menolak MRI, memotong laju ±100, dan melewati duplikat", () => {
    const result = parseEdmCsv(
      [
        "date,reflector,distance,rate",
        "2012-03-01,RS1,4000.001,145.2",
        "2012-03-02,RS1,4000.000,-145.2",
        "2012-03-02,RS1,4000.000,0",
        "2012-03-01,RM1,3000.0,1",
      ].join("\n"),
    );
    expect(result.rejectedMriCount).toBe(1);
    expect(result.duplicateCount).toBe(1);
    expect(result.clippedCount).toBe(2);
    expect(result.rows.map((r) => [r.rateMmDay, r.wasClipped])).toEqual([[100, true], [-100, true]]);
  });

  it("menolak header yang tidak lengkap", () => {
    expect(parseEdmCsv("date,reflector\n2012-03-01,RS1").headerError).toMatch(/Header wajib/);
  });

  it.each([
    ["2012-02-30,RS1,4000", /tanggal/],
    ["2012-03-01,RX9,4000", /tidak dikenal/],
    ["2012-03-01,RS1,", /kosong/],
    ["2012-03-01,RS1,4000000", /meter/],
  ])("menolak baris %s", (row, message) => {
    const result = parseEdmCsv(`date,reflector,distance\n${row}`);
    expect(result.rows).toHaveLength(0);
    expect(result.invalidCount).toBe(1);
    expect(result.errors[0]).toMatch(message);
  });

  it("menolak sektor yang tidak cocok dengan reflektor", () => {
    const result = parseEdmCsv("date,reflector,distance,sector\n2012-03-01,RS1,4000,BAB\n2012-03-01,RS1,4000,MRI");
    expect([result.invalidCount, result.rejectedMriCount]).toEqual([1, 1]);
  });
});
