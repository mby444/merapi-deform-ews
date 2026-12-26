import { describe, expect, it } from "vitest";
import { POST as replay } from "@/app/api/v1/backtest/replay/route";
import { GET as registry } from "@/app/api/v1/models/registry/route";
import { db } from "@/server/db";
import { jsonRequest } from "./helpers";

describe("registri dan replay", () => {
  it("TC-08: registri memuat 5 sektor, DEL tanpa model", async () => {
    const body = await (await registry()).json();
    expect(body.map((s: { sectorCode: string; bundles: unknown[] }) => [s.sectorCode, s.bundles.length])).toEqual([
      ["BAB", 2], ["DEL", 0], ["JRA", 2], ["KAL", 2], ["SEL", 2],
    ]);
  });

  it("TC-07: replay tidak menerbitkan tiket dan tercatat di audit", async () => {
    const tickets = await db().alertEvent.count();
    const response = await replay(jsonRequest("/x", "POST", { threshold: 0.3 }));
    expect(response.status).toBe(200);
    const body = await response.json();
    const [crisis, test] = body.regimes;
    expect([crisis.leadTime[0].detected, crisis.leadTime[0].warnedAhead]).toEqual([16, 11]);
    expect([test.leadTime[0].detected, test.leadTime[0].warnedAhead]).toEqual([36, 25]);
    expect(await db().alertEvent.count()).toBe(tickets);
    expect(await db().auditLog.count({ where: { action: "BACKTEST_REPLAYED" } })).toBe(1);
  });

  it("menolak ambang di luar rentang dan sektor tanpa model", async () => {
    expect((await replay(jsonRequest("/x", "POST", { threshold: 0.95 }))).status).toBe(400);
    expect((await replay(jsonRequest("/x", "POST", { sectorCode: "DEL" }))).status).toBe(422);
  });
});
