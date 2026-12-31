"use client";

import { Bar, BarChart, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

const axis = { stroke: "var(--muted-foreground)", fontSize: 12, tickLine: false } as const;

export type Series = { key: string; name: string; color: string; line?: boolean };

/** A phone-width chart. Every chart is paired with a text summary by its caller. */
export function Bars({ data, series, label }: { data: Record<string, unknown>[]; series: Series[]; label: string }) {
  const Chart = series.some((s) => s.line) ? ComposedChart : BarChart;
  const whole = data.every((row) => series.every((s) => s.line || Number.isInteger(row[s.key] ?? 0)));
  return (
    <div role="group" aria-label={label} className="h-48 w-full">
      <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 320, height: 192 }}>
        <Chart data={data} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis dataKey="label" {...axis} minTickGap={8} />
          <YAxis width={36} {...axis} axisLine={false} allowDecimals={!whole} />
          <Tooltip
            cursor={{ fill: "var(--elevated)" }}
            contentStyle={{ background: "var(--elevated)", border: "1px solid var(--border)", borderRadius: 12 }}
          />
          {series.map((s) =>
            s.line ? (
              <Line key={s.key} dataKey={s.key} name={s.name} stroke={s.color} strokeWidth={2} dot={false} isAnimationActive={false} />
            ) : (
              <Bar key={s.key} dataKey={s.key} name={s.name} fill={s.color} radius={[3, 3, 0, 0]} isAnimationActive={false} />
            ),
          )}
        </Chart>
      </ResponsiveContainer>
    </div>
  );
}
