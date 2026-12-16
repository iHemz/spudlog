"use client";

import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { SpendDay } from "@/lib/costs/dashboard";

// Theme accent for money spent, slate for the AFE line (globals.css).
const SPEND_COLOR = "#e2581a";
const AFE_COLOR = "#3a4553";
const AXIS = { fill: "#5b6675", fontSize: 12 };
const millions = (v: number) => `₦${(v / 1e6).toLocaleString("en-US", { maximumFractionDigits: 1 })}m`;

/** Cumulative spend by day against the AFE total. The page shows the same numbers as a table. */
export function SpendChart({ days, afeTotal }: { days: SpendDay[]; afeTotal: number }) {
  return (
    <div className="h-72 w-full" role="img" aria-label="Cumulative spend by day against the AFE">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={days} margin={{ top: 16, right: 16, bottom: 8, left: 8 }}>
          <CartesianGrid stroke="#eef0f3" vertical={false} />
          <XAxis dataKey="date" tickFormatter={(d: string) => d.slice(5)} minTickGap={24} tick={AXIS} tickLine={false} axisLine={{ stroke: "#d5dae1" }} />
          <YAxis width={72} tick={{ ...AXIS, fontFamily: "var(--font-mono)" }} tickLine={false} axisLine={false} tickFormatter={millions} domain={[0, (max: number) => Math.max(max, afeTotal) * 1.05]} />
          <Tooltip
            formatter={(v) => millions(Number(v))}
            contentStyle={{ background: "#0e1621", border: 0, borderRadius: 8, color: "#fff", fontSize: 13 }}
            labelStyle={{ color: "#fff", fontWeight: 600 }}
            itemStyle={{ color: "#d5dae1" }}
            cursor={{ stroke: "#d5dae1" }}
          />
          {afeTotal > 0 && (
            <ReferenceLine y={afeTotal} stroke={AFE_COLOR} strokeDasharray="6 4" label={{ value: "AFE", position: "insideTopLeft", fill: AFE_COLOR, fontSize: 12, fontWeight: 600 }} />
          )}
          <Line name="Spent to date" dataKey="cumulative" stroke={SPEND_COLOR} strokeWidth={3} dot={{ r: 3, strokeWidth: 0, fill: SPEND_COLOR }} activeDot={{ r: 5, stroke: "#fff", strokeWidth: 2 }} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
