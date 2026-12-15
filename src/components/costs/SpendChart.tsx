"use client";

import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { SpendDay } from "@/lib/costs/dashboard";

const SPEND_COLOR = "#ea580c";
const AFE_COLOR = "#64748b";
const millions = (v: number) => `₦${(v / 1e6).toLocaleString("en-US", { maximumFractionDigits: 1 })}m`;

/** Cumulative spend by day against the AFE total. The page shows the same numbers as a table. */
export function SpendChart({ days, afeTotal }: { days: SpendDay[]; afeTotal: number }) {
  return (
    <div className="h-72 w-full" role="img" aria-label="Cumulative spend by day against the AFE">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={days} margin={{ top: 16, right: 16, bottom: 8, left: 8 }}>
          <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" />
          <XAxis dataKey="date" tickFormatter={(d: string) => d.slice(5)} minTickGap={24} />
          <YAxis width={72} tickFormatter={millions} domain={[0, (max: number) => Math.max(max, afeTotal) * 1.05]} />
          <Tooltip formatter={(v) => millions(Number(v))} />
          {afeTotal > 0 && (
            <ReferenceLine y={afeTotal} stroke={AFE_COLOR} strokeDasharray="6 4" label={{ value: "AFE", position: "insideTopLeft", fill: AFE_COLOR }} />
          )}
          <Line name="Spent to date" dataKey="cumulative" stroke={SPEND_COLOR} strokeWidth={2.5} dot={{ r: 2.5 }} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
