"use client";

import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { PlanVsActualRow } from "@/lib/drilling/calc";

const PLAN_COLOR = "#94a3b8";
const ACTUAL_COLOR = "#ea580c";

/**
 * Days vs depth, the way drillers draw it: depth increases downward.
 * The same rows render as a table beside it, so the numbers survive if the
 * chart cannot draw (old browser, print, screen reader).
 */
export function PlanVsActualChart({ rows }: { rows: PlanVsActualRow[] }) {
  return (
    <div className="h-80 w-full" role="img" aria-label="Planned versus actual depth by day">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={rows} margin={{ top: 8, right: 16, bottom: 8, left: 8 }}>
          <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" />
          <XAxis
            dataKey="day"
            type="number"
            domain={[0, "dataMax"]}
            tickCount={10}
            label={{ value: "Days from spud", position: "insideBottom", offset: -4 }}
          />
          <YAxis
            reversed
            width={64}
            tickFormatter={(v: number) => v.toLocaleString("en-US")}
            label={{ value: "Depth (ft)", angle: -90, position: "insideLeft" }}
          />
          <Tooltip
            formatter={(value) => `${Number(value).toLocaleString("en-US")} ft`}
            labelFormatter={(day) => `Day ${day}`}
          />
          <Legend verticalAlign="top" height={28} />
          <Line
            name="Plan"
            dataKey="plannedFt"
            stroke={PLAN_COLOR}
            strokeWidth={2}
            strokeDasharray="6 4"
            dot={false}
            connectNulls
            isAnimationActive={false}
          />
          <Line
            name="Actual"
            dataKey="actualFt"
            stroke={ACTUAL_COLOR}
            strokeWidth={2.5}
            dot={{ r: 2.5 }}
            connectNulls
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
