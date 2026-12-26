"use client";

import { useState } from "react";
import { formatNumber } from "@/lib/format";
import { TimeChart } from "./time-chart";

/** Geser ambang hanya mengubah tampilan: tidak menyimpan dan tidak menerbitkan tiket (BR-05). */
export function ProbabilityPanel({ dates, values, operational }: { dates: string[]; values: (number | null)[]; operational: number }) {
  const [threshold, setThreshold] = useState(operational);
  const computed = values.filter((v): v is number => v !== null);
  const above = computed.filter((v) => v >= threshold).length;

  return (
    <div className="space-y-2">
      <TimeChart
        title="P(inflasi) untuk hari berikutnya"
        unit="peluang"
        dates={dates}
        series={[{ name: "P(inflasi)", color: "#6a4ce2", values }]}
        references={[{ value: threshold, label: `Ambang ${formatNumber(threshold)}` }]}
        domain={[0, 1]}
      />
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <label className="flex items-center gap-2">
          <span>Simulasi ambang</span>
          <input type="range" min={0.1} max={0.9} step={0.05} value={threshold} onChange={(e) => setThreshold(Number(e.target.value))} />
          <span className="tabular-nums">{formatNumber(threshold)}</span>
        </label>
        <span className="text-slate-600">
          {above} dari {computed.length} hari di atas ambang. Simulasi tidak menerbitkan tiket.
        </span>
      </div>
    </div>
  );
}
