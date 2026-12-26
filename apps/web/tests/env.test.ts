import { describe, expect, it } from "vitest";
import { serverEnv } from "@/lib/env";

describe("serverEnv", () => {
  it("memakai aturan laju -2 mm/hari sebagai pemicu baku", () => {
    const env = serverEnv({});
    expect(env.ALERT_TRIGGER).toBe("rule");
    expect(env.SLOPE_ALERT_MM_PER_DAY).toBe(-2);
    expect(env.DEFAULT_ALERT_THRESHOLD).toBe(0.3);
  });

  it("menolak pemicu yang tidak dikenal dan ambang laju positif", () => {
    expect(() => serverEnv({ ALERT_TRIGGER: "apa-saja" })).toThrow();
    expect(() => serverEnv({ SLOPE_ALERT_MM_PER_DAY: "2" })).toThrow();
  });
});
