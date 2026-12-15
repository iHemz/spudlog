/** The demo well and its costs, shaped as CostInputs for the demo pages and export. Pure. */
import { demoWell } from "../drilling/demoWell";
import { demoCosts, DEMO_FX_RATE, DEMO_WARN_PCT } from "./demoCosts";
import type { CostInputs } from "./report";

export function demoCostInputs(): CostInputs {
  const c = demoCosts();
  return {
    well: demoWell(),
    afe: { lines: c.afe, fxRateUsdNgn: DEMO_FX_RATE, overrunWarnPct: DEMO_WARN_PCT },
    vendors: c.vendors,
    contracts: c.contracts,
    lines: c.lines,
  };
}
