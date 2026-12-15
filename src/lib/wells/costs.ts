import type { AfeLine, CostBucket, Currency } from "@/lib/costs/afe";
import type { Contract, Vendor } from "@/lib/costs/contracts";
import type { CostLine, CostSource, CostStatus } from "@/lib/costs/costLines";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export interface WellAfe {
  lines: AfeLine[];
  fxRateUsdNgn: number | null;
  overrunWarnPct: number;
}

type Row = Record<string, unknown>;

/** A well's AFE and cost settings. RLS returns nothing for another company's well. */
export async function loadAfe(wellId: string): Promise<WellAfe> {
  const supabase = await createSupabaseServerClient();
  const [lines, settings] = await Promise.all([
    supabase.from("afe_lines").select("bucket, section_id, budget_amount, currency").eq("well_id", wellId),
    supabase.from("well_settings").select("fx_rate_usd_ngn, overrun_warn_pct").eq("well_id", wellId).maybeSingle(),
  ]);
  if (lines.error) throw new Error(`Could not load the AFE: ${lines.error.message}`);
  if (settings.error) throw new Error(`Could not load cost settings: ${settings.error.message}`);
  const s = settings.data as Row | null;
  return {
    lines: (lines.data as Row[]).map((r) => ({
      bucket: r.bucket as CostBucket,
      sectionId: (r.section_id as string | null) ?? null,
      budgetAmount: Number(r.budget_amount),
      currency: r.currency as Currency,
    })),
    fxRateUsdNgn: s?.fx_rate_usd_ngn == null ? null : Number(s.fx_rate_usd_ngn),
    overrunWarnPct: s?.overrun_warn_pct == null ? 90 : Number(s.overrun_warn_pct),
  };
}

const numOrNull = (v: unknown) => (v === null || v === undefined ? null : Number(v));

/** The company's vendors, by name. */
export async function listVendors(): Promise<Vendor[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.from("vendors").select("id, name, service_type").order("name");
  if (error) throw new Error(`Could not load vendors: ${error.message}`);
  return (data as Row[]).map((r) => ({ id: String(r.id), name: String(r.name), serviceType: String(r.service_type ?? "") }));
}

export function toContract(r: Row): Contract {
  const units = (r.unit_rates ?? {}) as Record<string, unknown>;
  return {
    id: String(r.id),
    vendorId: String(r.vendor_id),
    wellId: String(r.well_id),
    bucket: r.bucket as CostBucket,
    description: String(r.description ?? ""),
    dayRate: numOrNull(r.day_rate),
    standbyRate: numOrNull(r.standby_rate),
    unitRates: Object.fromEntries(Object.entries(units).map(([k, v]) => [k, Number(v)])),
    contractValue: numOrNull(r.contract_value),
    currency: r.currency as Currency,
    startDate: (r.start_date as string | null) ?? null,
    endDate: (r.end_date as string | null) ?? null,
  };
}

/** A well's contracts, by start date. */
export async function loadContracts(wellId: string): Promise<Contract[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("contracts")
    .select("*")
    .eq("well_id", wellId)
    .order("start_date", { ascending: true, nullsFirst: true });
  if (error) throw new Error(`Could not load contracts: ${error.message}`);
  return (data as Row[]).map(toContract);
}

/** A well's cost lines, newest first. */
export async function loadCostLines(wellId: string): Promise<CostLine[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("cost_lines")
    .select("*")
    .eq("well_id", wellId)
    .order("cost_date", { ascending: false })
    .order("created_at", { ascending: false });
  if (error) throw new Error(`Could not load cost lines: ${error.message}`);
  return (data as Row[]).map((r) => ({
    id: String(r.id),
    wellId: String(r.well_id),
    reportId: (r.report_id as string | null) ?? null,
    vendorId: (r.vendor_id as string | null) ?? null,
    contractId: (r.contract_id as string | null) ?? null,
    costDate: String(r.cost_date),
    bucket: r.bucket as CostBucket,
    sectionId: (r.section_id as string | null) ?? null,
    description: String(r.description ?? ""),
    rateItem: (r.rate_item as string | null) ?? null,
    quantity: Number(r.quantity),
    rate: Number(r.rate),
    amount: Number(r.amount),
    currency: r.currency as Currency,
    status: r.status as CostStatus,
    ticketRef: String(r.ticket_ref ?? ""),
    source: r.source as CostSource,
  }));
}
