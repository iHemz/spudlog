"use client";

import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { monthLabel, type CashMonth } from "@/lib/costs/cashPlan";

const millions = (v: number) => `₦${(v / 1e6).toLocaleString("en-US", { maximumFractionDigits: 1 })}m`;
const SERIES = [
  { key: "paid", name: "Paid", color: "#16a34a" },
  { key: "invoiced", name: "Invoiced", color: "#ea580c" },
  { key: "committed", name: "Committed", color: "#f59e0b" },
  { key: "forecast", name: "Forecast", color: "#94a3b8" },
] as const;

/** Cash out by month, stacked by stage. The page shows the same numbers as a table. */
export function CashChart({ months }: { months: CashMonth[] }) {
  return (
    <div className="h-72 w-full" role="img" aria-label="Cash out by month">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={months} margin={{ top: 8, right: 16, bottom: 8, left: 8 }}>
          <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="month" tickFormatter={monthLabel} />
          <YAxis width={72} tickFormatter={millions} />
          <Tooltip formatter={(v) => millions(Number(v))} labelFormatter={(m) => monthLabel(String(m))} />
          <Legend verticalAlign="top" height={28} />
          {SERIES.map((s) => (
            <Bar key={s.key} dataKey={s.key} name={s.name} stackId="cash" fill={s.color} isAnimationActive={false} />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
