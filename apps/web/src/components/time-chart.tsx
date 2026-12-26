"use client";

import { useEffect, useRef, useState } from "react";
import { formatDate, formatNumber } from "@/lib/format";

export interface ChartSeries {
  name: string;
  color: string;
  values: (number | null)[];
}

interface Props {
  title: string;
  unit: string;
  dates: string[];
  series: ChartSeries[];
  references?: { value: number; label: string }[];
  domain?: [number, number];
  digits?: number;
}

const HEIGHT = 240;
const PAD = { top: 12, right: 12, bottom: 24, left: 52 };

function niceTicks(min: number, max: number): number[] {
  const raw = (max - min) / 4;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= raw) ?? 10 * power;
  const ticks: number[] = [];
  for (let v = Math.ceil(min / step) * step; v <= max + step / 1e6; v += step) ticks.push(Number(v.toFixed(10)));
  return ticks;
}

/** Garis hanya menyambung hari berurutan yang terukur: celah data tidak pernah diisi. */
function segments(values: (number | null)[], x: (i: number) => number, y: (v: number) => number) {
  let path = "";
  values.forEach((value, i) => {
    if (value === null) return;
    path += `${i > 0 && values[i - 1] !== null ? "L" : "M"}${x(i).toFixed(1)} ${y(value).toFixed(1)}`;
  });
  return path;
}

export function TimeChart({ title, unit, dates, series, references = [], domain, digits = 2 }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(720);
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    if (!box.current) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(280, entry.contentRect.width)));
    observer.observe(box.current);
    return () => observer.disconnect();
  }, []);

  const present = series.flatMap((s) => s.values.filter((v): v is number => v !== null));
  const all = [...present, ...references.map((r) => r.value)];
  let [min, max] = domain ?? [Math.min(...all), Math.max(...all)];
  if (!domain) {
    const pad = (max - min || 1) * 0.08;
    min -= pad;
    max += pad;
  }
  const plot = width - PAD.left - PAD.right;
  const x = (i: number) => PAD.left + (dates.length > 1 ? (i / (dates.length - 1)) * plot : plot / 2);
  const y = (v: number) => PAD.top + (1 - (v - min) / (max - min)) * (HEIGHT - PAD.top - PAD.bottom);
  const ticks = present.length > 0 ? niceTicks(min, max) : [];
  const tickDigits = Math.max(0, ...ticks.map((t) => String(t).split(".")[1]?.length ?? 0));
  const xTicks = [0, 0.5, 1].map((f) => Math.round(f * (dates.length - 1)));
  const rows = dates.map((date, i) => ({ date, values: series.map((s) => s.values[i]) }))
    .filter((row) => row.values.some((v) => v !== null));

  return (
    <figure className="rounded-lg border border-slate-200 bg-white p-4">
      <figcaption className="font-medium">
        {title} <span className="text-sm font-normal text-slate-500">({unit})</span>
      </figcaption>
      {series.length > 1 && (
        <ul className="mt-1 flex flex-wrap gap-x-4 text-xs text-slate-600">
          {series.map((s) => (
            <li key={s.name} className="flex items-center gap-1">
              <span aria-hidden className="inline-block h-2 w-2 rounded-full" style={{ background: s.color }} />
              {s.name}
            </li>
          ))}
        </ul>
      )}
      <div ref={box} className="relative mt-2">
        {present.length === 0 ? (
          <p className="py-16 text-center text-sm text-slate-500">Tidak ada data pada rentang ini.</p>
        ) : (
          <svg
            width="100%"
            height={HEIGHT}
            viewBox={`0 0 ${width} ${HEIGHT}`}
            role="img"
            aria-label={`${title}. Nilai lengkap ada pada tabel di bawah grafik.`}
            onPointerMove={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const ratio = ((e.clientX - rect.left) * (width / rect.width) - PAD.left) / plot;
              setHover(Math.min(dates.length - 1, Math.max(0, Math.round(ratio * (dates.length - 1)))));
            }}
            onPointerLeave={() => setHover(null)}
          >
            {ticks.map((tick) => (
              <g key={tick}>
                <line x1={PAD.left} x2={width - PAD.right} y1={y(tick)} y2={y(tick)} stroke="#e2e8f0" />
                <text x={PAD.left - 8} y={y(tick) + 4} textAnchor="end" fontSize={11} fill="#64748b">
                  {formatNumber(tick, tickDigits)}
                </text>
              </g>
            ))}
            {xTicks.map((i, n) => (
              <text key={n} x={x(i)} y={HEIGHT - 6} fontSize={11} fill="#64748b" textAnchor={(["start", "middle", "end"] as const)[n]}>
                {formatDate(dates[i])}
              </text>
            ))}
            {series.map((s) => (
              <g key={s.name}>
                <path d={segments(s.values, x, y)} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
                {s.values.map((v, i) =>
                  v === null ? null : <circle key={i} cx={x(i)} cy={y(v)} r={dates.length > 120 ? 1.5 : 3} fill={s.color} />,
                )}
              </g>
            ))}
            {references.map((r) => (
              <g key={r.label}>
                <line x1={PAD.left} x2={width - PAD.right} y1={y(r.value)} y2={y(r.value)} stroke="#475569" strokeWidth={1.5} strokeDasharray="6 4" />
                <text x={width - PAD.right} y={y(r.value) - 4} textAnchor="end" fontSize={11} fill="#475569" stroke="#fff" strokeWidth={3} paintOrder="stroke">{r.label}</text>
              </g>
            ))}
            {hover !== null && (
              <g pointerEvents="none">
                <line x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={HEIGHT - PAD.bottom} stroke="#94a3b8" />
                {series.map((s) => {
                  const v = s.values[hover];
                  return v === null ? null : <circle key={s.name} cx={x(hover)} cy={y(v)} r={4} fill={s.color} stroke="#fff" strokeWidth={2} />;
                })}
              </g>
            )}
          </svg>
        )}
        {hover !== null && present.length > 0 && (
          <div
            className="pointer-events-none absolute top-2 z-10 rounded border border-slate-200 bg-white px-2 py-1 text-xs shadow"
            style={x(hover) > width / 2 ? { right: width - x(hover) + 8 } : { left: x(hover) + 8 }}
          >
            <p className="font-medium">{formatDate(dates[hover])}</p>
            {series.map((s) => (
              <p key={s.name} className="flex items-center gap-1 whitespace-nowrap">
                <span aria-hidden className="inline-block h-2 w-2 rounded-full" style={{ background: s.color }} />
                {s.name}: {s.values[hover] === null ? "tidak ada data" : `${formatNumber(s.values[hover], digits)} ${unit}`}
              </p>
            ))}
          </div>
        )}
      </div>
      <details className="mt-2 text-xs">
        <summary className="cursor-pointer text-slate-500">Lihat tabel ({rows.length} hari berdata)</summary>
        <div className="mt-1 max-h-56 overflow-auto">
          <table className="w-full text-right tabular-nums">
            <thead>
              <tr className="text-slate-500">
                <th className="text-left font-medium">Tanggal</th>
                {series.map((s) => <th key={s.name} className="font-medium">{s.name}</th>)}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.date} className="border-t border-slate-100">
                  <td className="text-left">{formatDate(row.date)}</td>
                  {row.values.map((v, i) => <td key={i}>{v === null ? "–" : formatNumber(v, digits)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
