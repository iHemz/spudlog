"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { canWriteCosts } from "@/lib/auth/roles";
import { requireMember, type Member } from "@/lib/auth/session";
import { COST_BUCKETS, CURRENCIES } from "@/lib/costs/afe";
import { checkContract, type Contract } from "@/lib/costs/contracts";
import { checkCostLine, COST_STATUSES, type CostLineInput } from "@/lib/costs/costLines";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { fillSummary, planFill } from "@/lib/costs/fillFromDdrs";
import { listVendors, loadContracts, loadCostLines, toContract } from "@/lib/wells/costs";
import { loadWell } from "@/lib/wells/queries";

export type Result = { errors: string[]; id?: string; count?: number };

const money = z.number().min(0).finite();
const date = z.iso.date();

async function costWriter(): Promise<Member | Result> {
  const member = await requireMember();
  return canWriteCosts(member.role) ? member : { errors: ["Viewers can't change costs."] };
}
const isResult = (x: Member | Result): x is Result => "errors" in x;
const done = (wellId: string) => revalidatePath(`/wells/${wellId}/costs`, "layout");

// ── Vendors ─────────────────────────────────────────────────────────────

const vendorSchema = z.object({ name: z.string().trim().min(1).max(120), serviceType: z.string().trim().max(80) });

export async function addVendor(wellId: string, input: z.input<typeof vendorSchema>): Promise<Result> {
  const member = await costWriter();
  if (isResult(member)) return member;
  const parsed = vendorSchema.safeParse(input);
  if (!parsed.success) return { errors: ["Enter the vendor's name."] };
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("vendors")
    .insert({ company_id: member.company.id, name: parsed.data.name, service_type: parsed.data.serviceType })
    .select("id")
    .single();
  if (error) {
    return { errors: [error.code === "23505" ? `${parsed.data.name} is already a vendor.` : `Could not add the vendor: ${error.message}`] };
  }
  done(wellId);
  return { errors: [], id: String(data.id) };
}

// ── Contracts ───────────────────────────────────────────────────────────

const contractSchema = z.object({
  id: z.uuid().nullable(),
  wellId: z.uuid(),
  vendorId: z.uuid(),
  bucket: z.enum(COST_BUCKETS),
  description: z.string().trim().max(200),
  dayRate: money.nullable(),
  standbyRate: money.nullable(),
  unitRates: z.record(z.string().trim().min(1).max(60), money),
  contractValue: money.nullable(),
  currency: z.enum(CURRENCIES),
  startDate: date.nullable(),
  endDate: date.nullable(),
});
export type ContractForm = z.input<typeof contractSchema>;

export async function saveContract(input: ContractForm): Promise<Result> {
  const member = await costWriter();
  if (isResult(member)) return member;
  const problems = checkContract({ ...input, vendorId: input.vendorId ?? "" });
  if (problems.length) return { errors: problems };
  const parsed = contractSchema.safeParse(input);
  if (!parsed.success) return { errors: ["Some values aren't valid; check the rates and dates."] };
  const c = parsed.data;
  const row = {
    vendor_id: c.vendorId,
    bucket: c.bucket,
    description: c.description,
    day_rate: c.dayRate,
    standby_rate: c.standbyRate,
    unit_rates: c.unitRates,
    contract_value: c.contractValue,
    currency: c.currency,
    start_date: c.startDate,
    end_date: c.endDate,
  };
  const supabase = await createSupabaseServerClient();
  const { data, error } = c.id
    ? await supabase.from("contracts").update(row).eq("id", c.id).eq("well_id", c.wellId).select("id").maybeSingle()
    : await supabase.from("contracts").insert({ ...row, company_id: member.company.id, well_id: c.wellId }).select("id").single();
  if (error) return { errors: [`Could not save the contract: ${error.message}`] };
  if (!data) return { errors: ["Contract not found."] };
  done(c.wellId);
  return { errors: [], id: String(data.id) };
}

export async function deleteContract(wellId: string, id: string): Promise<Result> {
  const member = await costWriter();
  if (isResult(member)) return member;
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("contracts").delete().eq("id", id).eq("well_id", wellId);
  if (error) return { errors: [`Could not delete the contract: ${error.message}`] };
  done(wellId);
  return { errors: [] };
}

// ── Cost lines ──────────────────────────────────────────────────────────

const lineSchema = z.object({
  costDate: date,
  vendorId: z.uuid().nullable(),
  contractId: z.uuid().nullable(),
  bucket: z.enum(COST_BUCKETS),
  sectionId: z.uuid().nullable(),
  description: z.string().trim().max(300),
  rateItem: z.string().trim().min(1).max(60).nullable(),
  quantity: z.number().positive().finite(),
  rate: money,
  currency: z.enum(CURRENCIES),
  status: z.enum(COST_STATUSES),
  ticketRef: z.string().trim().max(60),
});
export type CostLineForm = z.input<typeof lineSchema>;

async function contractFor(id: string | null, wellId: string): Promise<Contract | null | "missing"> {
  if (!id) return null;
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.from("contracts").select("*").eq("id", id).eq("well_id", wellId).maybeSingle();
  return data ? toContract(data) : "missing";
}

const lineRow = (l: z.output<typeof lineSchema>) => ({
  cost_date: l.costDate,
  vendor_id: l.vendorId,
  contract_id: l.contractId,
  bucket: l.bucket,
  section_id: l.sectionId,
  description: l.description,
  rate_item: l.rateItem,
  quantity: l.quantity,
  rate: l.rate,
  currency: l.currency,
  status: l.status,
  ticket_ref: l.ticketRef,
});

export async function addCostLine(wellId: string, input: CostLineForm): Promise<Result> {
  const member = await costWriter();
  if (isResult(member)) return member;
  const first = checkCostLine(input as CostLineInput, null);
  if (first.length) return { errors: first };
  const parsed = lineSchema.safeParse(input);
  if (!parsed.success) return { errors: ["Some values aren't valid; check the vendor, contract and section."] };
  const contract = await contractFor(parsed.data.contractId, wellId);
  if (contract === "missing") return { errors: ["That contract isn't on this well."] };
  const problems = checkCostLine(parsed.data, contract);
  if (problems.length) return { errors: problems };
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("cost_lines")
    .insert({ ...lineRow(parsed.data), company_id: member.company.id, well_id: wellId, source: "manual", created_by: member.userId })
    .select("id")
    .single();
  if (error) return { errors: [`Could not save the cost: ${error.message}`] };
  done(wellId);
  return { errors: [], id: String(data.id) };
}

export async function setCostStatus(wellId: string, ids: string[], status: (typeof COST_STATUSES)[number]): Promise<Result> {
  const member = await costWriter();
  if (isResult(member)) return member;
  if (!(COST_STATUSES as readonly string[]).includes(status) || ids.length === 0) return { errors: ["Nothing to update."] };
  const supabase = await createSupabaseServerClient();
  const { error, count } = await supabase.from("cost_lines").update({ status }, { count: "exact" }).in("id", ids).eq("well_id", wellId);
  if (error) return { errors: [`Could not update: ${error.message}`] };
  done(wellId);
  return { errors: [], count: count ?? 0 };
}

export async function deleteCostLine(wellId: string, id: string): Promise<Result> {
  const member = await costWriter();
  if (isResult(member)) return member;
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("cost_lines").delete().eq("id", id).eq("well_id", wellId);
  if (error) return { errors: [`Could not delete the cost: ${error.message}`] };
  done(wellId);
  return { errors: [] };
}

// ── Vendor statement import ─────────────────────────────────────────────

const importSchema = z.object({
  wellId: z.uuid(),
  vendorId: z.uuid(),
  contractId: z.uuid().nullable(),
  status: z.enum(COST_STATUSES),
  lines: z
    .array(
      lineSchema.pick({ costDate: true, bucket: true, description: true, rateItem: true, quantity: true, rate: true, currency: true, ticketRef: true }),
    )
    .min(1)
    .max(500),
});
export type StatementImport = z.input<typeof importSchema>;

/** Saves a parsed statement's lines in one insert; tickets already recorded for the vendor are skipped. */
export async function importStatement(input: StatementImport): Promise<Result & { skipped?: number }> {
  const member = await costWriter();
  if (isResult(member)) return member;
  const parsed = importSchema.safeParse(input);
  if (!parsed.success) return { errors: ["Some lines aren't valid; read the statement again."] };
  const { wellId, vendorId, contractId, status, lines } = parsed.data;
  const contract = await contractFor(contractId, wellId);
  if (contract === "missing") return { errors: ["That contract isn't on this well."] };
  if (contract && contract.vendorId !== vendorId) return { errors: ["That contract belongs to another vendor."] };

  const supabase = await createSupabaseServerClient();
  const { data: existing, error: readError } = await supabase
    .from("cost_lines")
    .select("ticket_ref")
    .eq("well_id", wellId)
    .eq("vendor_id", vendorId)
    .neq("ticket_ref", "");
  if (readError) return { errors: [`Could not check existing tickets: ${readError.message}`] };
  const seen = new Set((existing ?? []).map((r) => String(r.ticket_ref).trim().toLowerCase()));
  const fresh = lines.filter((l) => !l.ticketRef || !seen.has(l.ticketRef.toLowerCase()));

  const problems = fresh.flatMap((l, i) =>
    checkCostLine({ ...l, vendorId, contractId, sectionId: null, status }, contract).map((e) => `Line ${i + 1}: ${e}`),
  );
  if (problems.length) return { errors: problems.slice(0, 10) };
  if (fresh.length) {
    const { error } = await supabase.from("cost_lines").insert(
      fresh.map((l) => ({
        ...lineRow({ ...l, vendorId, contractId, sectionId: null, status }),
        company_id: member.company.id,
        well_id: wellId,
        source: "import",
        created_by: member.userId,
      })),
    );
    if (error) return { errors: [`Could not save the statement: ${error.message}`] };
  }
  done(wellId);
  return { errors: [], count: fresh.length, skipped: lines.length - fresh.length };
}

// ── Fill from DDRs ──────────────────────────────────────────────────────

const fillSchema = z.object({ wellId: z.uuid(), from: date.nullable(), to: date.nullable() });

/**
 * Turns the well's daily reports into day-rate and standby cost lines.
 * Everything is re-read and re-planned here; the screen's preview is only a guide.
 */
export async function fillFromDdrs(input: z.input<typeof fillSchema>): Promise<Result & { replaced?: number; removed?: number; locked?: number }> {
  const member = await costWriter();
  if (isResult(member)) return member;
  const parsed = fillSchema.safeParse(input);
  if (!parsed.success) return { errors: ["Check the dates."] };
  const { wellId, from, to } = parsed.data;
  const [well, contracts, vendors, existing] = await Promise.all([loadWell(wellId), loadContracts(wellId), listVendors(), loadCostLines(wellId)]);
  if (!well) return { errors: ["Well not found."] };

  const plan = planFill({ reports: well.reports, activities: well.activities, events: well.nptEvents, contracts, vendors, existing, from, to });
  const s = fillSummary(plan);
  const supabase = await createSupabaseServerClient();
  // Delete first, then insert: a failed insert leaves a gap that running Fill again restores.
  if (s.deleteIds.length) {
    const { error } = await supabase
      .from("cost_lines")
      .delete()
      .in("id", s.deleteIds)
      .eq("well_id", wellId)
      .eq("source", "ddr")
      .eq("status", "committed");
    if (error) return { errors: [`Could not update the filled costs: ${error.message}`] };
  }
  if (s.lines.length) {
    const { error } = await supabase.from("cost_lines").insert(
      s.lines.map((l) => ({
        company_id: member.company.id,
        well_id: wellId,
        report_id: l.reportId,
        vendor_id: l.vendorId,
        contract_id: l.contractId,
        cost_date: l.costDate,
        bucket: l.bucket,
        section_id: l.sectionId,
        description: l.description,
        rate_item: l.rateItem,
        quantity: l.quantity,
        rate: l.rate,
        currency: l.currency,
        status: "committed",
        source: "ddr",
        created_by: member.userId,
      })),
    );
    if (error) return { errors: [`Could not save the filled costs: ${error.message}. Run Fill again to restore them.`] };
  }
  done(wellId);
  return { errors: [], count: s.newDays + s.replaced, replaced: s.replaced, removed: s.removed, locked: s.locked };
}

/** Removes lines filled from DDRs (only those still committed), e.g. where the vendor's ticket now charges the day. */
export async function removeFilledLines(wellId: string, ids: string[]): Promise<Result> {
  const member = await costWriter();
  if (isResult(member)) return member;
  if (!ids.length || ids.some((id) => !z.uuid().safeParse(id).success)) return { errors: ["Nothing to remove."] };
  const supabase = await createSupabaseServerClient();
  const { error, count } = await supabase
    .from("cost_lines")
    .delete({ count: "exact" })
    .in("id", ids)
    .eq("well_id", wellId)
    .eq("source", "ddr")
    .eq("status", "committed");
  if (error) return { errors: [`Could not remove the lines: ${error.message}`] };
  done(wellId);
  return { errors: [], count: count ?? 0 };
}
