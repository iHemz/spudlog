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

// The theme's plan blue and accent (globals.css): plan is cool, what happened is warm.
const PLAN_COLOR = "#2f6fde";
const ACTUAL_COLOR = "#e2581a";
const AXIS = { fill: "#5b6675", fontSize: 12 };

/**
 * Days vs depth, the way drillers draw it: depth increases downward.
 * The same rows render as a table beside it, so the numbers survive if the
 * chart cannot draw (old browser, print, screen reader).
 */
export function PlanVsActualChart({ rows }: { rows: PlanVsActualRow[] }) {
  return (
    <div className="h-72 w-full md:h-80" role="img" aria-label="Planned versus actual depth by day">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={rows} margin={{ top: 8, right: 16, bottom: 8, left: 8 }}>
          <CartesianGrid stroke="#eef0f3" vertical={false} />
          <XAxis
            dataKey="day"
            type="number"
            domain={[0, "dataMax"]}
            tickCount={10}
            tick={AXIS}
            tickLine={false}
            axisLine={{ stroke: "#d5dae1" }}
            label={{ value: "Days from spud", position: "insideBottom", offset: -4, ...AXIS }}
          />
          <YAxis
            reversed
            width={64}
            tick={{ ...AXIS, fontFamily: "var(--font-mono)" }}
            tickLine={false}
            axisLine={false}
            tickFormatter={(v: number) => v.toLocaleString("en-US")}
            label={{ value: "Depth (ft)", angle: -90, position: "insideLeft", ...AXIS }}
          />
          <Tooltip
            formatter={(value) => `${Number(value).toLocaleString("en-US")} ft`}
            labelFormatter={(day) => `Day ${day}`}
            contentStyle={{ background: "#0e1621", border: 0, borderRadius: 8, color: "#fff", fontSize: 13 }}
            labelStyle={{ color: "#fff", fontWeight: 600 }}
            itemStyle={{ color: "#d5dae1" }}
            cursor={{ stroke: "#d5dae1" }}
          />
          <Legend verticalAlign="top" align="right" height={32} iconType="plainline" wrapperStyle={{ fontSize: 13, color: "#3a4553" }} />
          <Line
            name="Plan"
            dataKey="plannedFt"
            stroke={PLAN_COLOR}
            strokeWidth={2.25}
            dot={false}
            connectNulls
            isAnimationActive={false}
          />
          <Line
            name="Actual"
            dataKey="actualFt"
            stroke={ACTUAL_COLOR}
            strokeWidth={3}
            dot={{ r: 3, strokeWidth: 0, fill: ACTUAL_COLOR }}
            activeDot={{ r: 5, stroke: "#fff", strokeWidth: 2 }}
            connectNulls
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
