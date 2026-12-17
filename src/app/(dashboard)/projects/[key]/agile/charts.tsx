"use client";

import { useState, type PointerEvent } from "react";
import type { Burndown } from "@/lib/planning";

// Hand-drawn SVG charts in the app's tokens: primary for the measured series, muted ink for reference lines,
// hairline recessive grid, hover tooltips, and a table for screen readers.

const W = 520;
const H = 220;
const PAD = { top: 16, right: 64, bottom: 28, left: 36 };
const plotW = W - PAD.left - PAD.right;
const plotH = H - PAD.top - PAD.bottom;

const fmt = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en", { month: "short", day: "numeric", timeZone: "UTC" });

/** Clean tick values from 0 to max. */
function ticks(max: number, count = 4) {
  if (max <= 0) return [0];
  const raw = max / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((s) => s * mag).find((s) => s >= raw) ?? raw;
  const out: number[] = [];
  for (let v = 0; v <= max + step * 0.001; v += step) out.push(Math.round(v * 100) / 100);
  if (out.at(-1)! < max) out.push(out.at(-1)! + step);
  return out;
}

function Tooltip({ x, y, lines }: { x: number; y: number; lines: string[] }) {
  return (
    <div
      role="tooltip"
      className="bg-card shadow-soft pointer-events-none absolute z-10 rounded-lg border px-3 py-2 text-xs whitespace-nowrap"
      style={{ left: `${(x / W) * 100}%`, top: `${(y / H) * 100}%`, transform: "translate(-50%, calc(-100% - 10px))" }}
    >
      {lines.map((l, i) => (
        <div key={i} className={i === 0 ? "font-medium" : "text-muted-foreground tabular-nums"}>
          {l}
        </div>
      ))}
    </div>
  );
}

export function BurndownChart({ data, today }: { data: Burndown; today: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const n = data.points.length;
  const yTicks = ticks(data.total);
  const yMax = yTicks.at(-1) || 1;
  const px = (i: number) => PAD.left + (n === 1 ? plotW / 2 : (i / (n - 1)) * plotW);
  const py = (v: number) => PAD.top + plotH - (v / yMax) * plotH;
  const actual = data.points.map((p, i) => ({ ...p, i })).filter((p) => p.remaining !== null);
  const last = actual.at(-1);
  const unit = data.unit === "points" ? "pts" : "tickets";
  const line = (pts: { x: number; y: number }[]) => pts.map((p, i) => `${i ? "L" : "M"}${p.x},${p.y}`).join("");
  const idealPath = line(data.points.map((p, i) => ({ x: px(i), y: py(p.ideal) })));
  const actualPath = line(actual.map((p) => ({ x: px(p.i), y: py(p.remaining!) })));
  const area = actual.length ? `${actualPath}L${px(actual.at(-1)!.i)},${py(0)}L${px(actual[0].i)},${py(0)}Z` : "";
  const labelEvery = Math.ceil(n / 7);

  const onMove = (e: PointerEvent<SVGRectElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const rel = (e.clientX - rect.left) / rect.width;
    setHover(Math.min(n - 1, Math.max(0, Math.round(rel * (n - 1)))));
  };
  const h = hover !== null ? data.points[hover] : null;

  return (
    <figure className="grid gap-3">
      <ul className="text-muted-foreground flex flex-wrap gap-4 text-xs" aria-label="Legend">
        <li className="inline-flex items-center gap-1.5">
          <span className="bg-primary h-0.5 w-4 rounded-full" /> Remaining
        </li>
        <li className="inline-flex items-center gap-1.5">
          <span className="bg-muted-foreground/70 h-px w-4" /> Ideal
        </li>
      </ul>
      <div className="relative">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="h-auto w-full overflow-visible"
          role="img"
          aria-label={`Burndown: ${last?.remaining ?? data.total} ${unit} remaining of ${data.total}`}
        >
          {yTicks.map((v) => (
            <g key={v}>
              <line x1={PAD.left} x2={PAD.left + plotW} y1={py(v)} y2={py(v)} className="stroke-border" strokeWidth={1} />
              <text
                x={PAD.left - 8}
                y={py(v)}
                dy="0.32em"
                textAnchor="end"
                className="fill-muted-foreground text-[12px] tabular-nums"
              >
                {v}
              </text>
            </g>
          ))}
          {data.points.map((p, i) =>
            i % labelEvery === 0 || i === n - 1 ? (
              <text key={p.date} x={px(i)} y={H - 8} textAnchor="middle" className="fill-muted-foreground text-[12px]">
                {fmt(p.date)}
              </text>
            ) : null,
          )}
          <path d={idealPath} fill="none" className="stroke-muted-foreground/70" strokeWidth={1.5} strokeLinecap="round" />
          {area && <path d={area} className="fill-primary" opacity={0.1} />}
          <path
            d={actualPath}
            fill="none"
            className="stroke-primary"
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          {last && (
            <>
              <circle cx={px(last.i)} cy={py(last.remaining!)} r={4} className="fill-primary stroke-card" strokeWidth={2} />
              <text
                x={px(last.i) + 10}
                y={py(last.remaining!)}
                dy="0.32em"
                className="fill-foreground text-[12px] font-medium tabular-nums"
              >
                {last.remaining} {unit}
              </text>
            </>
          )}
          {h && hover !== null && (
            <g pointerEvents="none">
              <line
                x1={px(hover)}
                x2={px(hover)}
                y1={PAD.top}
                y2={PAD.top + plotH}
                className="stroke-foreground/30"
                strokeWidth={1}
              />
              {h.remaining !== null && (
                <circle cx={px(hover)} cy={py(h.remaining)} r={4} className="fill-primary stroke-card" strokeWidth={2} />
              )}
            </g>
          )}
          <rect
            x={PAD.left}
            y={PAD.top}
            width={plotW}
            height={plotH}
            fill="transparent"
            onPointerMove={onMove}
            onPointerLeave={() => setHover(null)}
          />
        </svg>
        {h && hover !== null && (
          <Tooltip
            x={px(hover)}
            y={py(h.remaining ?? h.ideal)}
            lines={[
              `${fmt(h.date)}${h.date === today ? " · today" : ""}`,
              h.remaining !== null ? `Remaining: ${h.remaining} ${unit}` : "Not reached yet",
              `Ideal: ${h.ideal} ${unit}`,
            ]}
          />
        )}
      </div>
      <details className="text-sm">
        <summary className="text-muted-foreground cursor-pointer text-xs">Show as table</summary>
        <table className="mt-2 w-full text-xs tabular-nums">
          <thead>
            <tr className="text-muted-foreground text-left">
              <th className="py-1 font-medium">Day</th>
              <th className="py-1 font-medium">Remaining</th>
              <th className="py-1 font-medium">Ideal</th>
            </tr>
          </thead>
          <tbody>
            {data.points.map((p) => (
              <tr key={p.date} className="border-t">
                <td className="py-1">{fmt(p.date)}</td>
                <td className="py-1">{p.remaining ?? "—"}</td>
                <td className="py-1">{p.ideal}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}

export function VelocityChart({
  sprints,
  average,
}: {
  sprints: { id: string; name: string; points: number; tickets: number }[];
  average: number | null;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const yTicks = ticks(Math.max(...sprints.map((s) => s.points), average ?? 0, 1));
  const yMax = yTicks.at(-1) || 1;
  const band = plotW / sprints.length;
  const barW = Math.min(24, band * 0.6);
  const py = (v: number) => PAD.top + plotH - (v / yMax) * plotH;
  const cx = (i: number) => PAD.left + band * i + band / 2;
  const r = 4;

  return (
    <figure className="grid gap-3">
      <div className="relative">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="h-auto w-full overflow-visible"
          role="img"
          aria-label={`Velocity of the last ${sprints.length} sprints`}
        >
          {yTicks.map((v) => (
            <g key={v}>
              <line x1={PAD.left} x2={PAD.left + plotW} y1={py(v)} y2={py(v)} className="stroke-border" strokeWidth={1} />
              <text
                x={PAD.left - 8}
                y={py(v)}
                dy="0.32em"
                textAnchor="end"
                className="fill-muted-foreground text-[12px] tabular-nums"
              >
                {v}
              </text>
            </g>
          ))}
          {sprints.map((s, i) => {
            const top = py(s.points);
            const height = PAD.top + plotH - top;
            const x0 = cx(i) - barW / 2;
            // Rounded data end, square at the baseline.
            const d =
              height <= 0
                ? ""
                : height < r
                  ? `M${x0},${top}h${barW}v${height}h${-barW}Z`
                  : `M${x0},${top + height}V${top + r}q0,${-r} ${r},${-r}h${barW - 2 * r}q${r},0 ${r},${r}V${top + height}Z`;
            return (
              <g key={s.id} onPointerEnter={() => setHover(i)} onPointerLeave={() => setHover(null)}>
                <rect x={PAD.left + band * i} y={PAD.top} width={band} height={plotH} fill="transparent" />
                {d && <path d={d} className="fill-primary" opacity={hover === null || hover === i ? 1 : 0.55} />}
                <text x={cx(i)} y={top - 6} textAnchor="middle" className="fill-foreground text-[12px] font-medium tabular-nums">
                  {s.points}
                </text>
                <text x={cx(i)} y={H - 8} textAnchor="middle" className="fill-muted-foreground text-[12px]">
                  {s.name.length > 12 ? `${s.name.slice(0, 11)}…` : s.name}
                </text>
              </g>
            );
          })}
          {average !== null && (
            <g pointerEvents="none">
              <line
                x1={PAD.left}
                x2={PAD.left + plotW}
                y1={py(average)}
                y2={py(average)}
                className="stroke-muted-foreground/70"
                strokeWidth={1.5}
              />
              <text
                x={PAD.left + plotW + 6}
                y={py(average)}
                dy="0.32em"
                className="fill-muted-foreground text-[12px] tabular-nums"
              >
                avg {Math.round(average * 10) / 10}
              </text>
            </g>
          )}
        </svg>
        {hover !== null && (
          <Tooltip
            x={cx(hover)}
            y={py(sprints[hover].points)}
            lines={[sprints[hover].name, `${sprints[hover].points} points`, `${sprints[hover].tickets} tickets done`]}
          />
        )}
      </div>
      <details className="text-sm">
        <summary className="text-muted-foreground cursor-pointer text-xs">Show as table</summary>
        <table className="mt-2 w-full text-xs tabular-nums">
          <thead>
            <tr className="text-muted-foreground text-left">
              <th className="py-1 font-medium">Sprint</th>
              <th className="py-1 font-medium">Points done</th>
              <th className="py-1 font-medium">Tickets done</th>
            </tr>
          </thead>
          <tbody>
            {sprints.map((s) => (
              <tr key={s.id} className="border-t">
                <td className="py-1">{s.name}</td>
                <td className="py-1">{s.points}</td>
                <td className="py-1">{s.tickets}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
