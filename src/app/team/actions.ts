"use server";

import { revalidatePath } from "next/cache";
import { inviteSchema, parseForm, ROLES, type FormState } from "@/lib/auth/forms";
import { siteOrigin } from "@/lib/auth/origin";
import { requireMember } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const joinLink = async (token: string) => `${await siteOrigin()}/join/${token}`;

/** Creates an invitation and returns its link to share. RLS limits this to admins. */
export async function inviteMember(_: FormState, formData: FormData): Promise<FormState> {
  const member = await requireMember();
  if (member.role !== "admin") return { error: "Only admins can invite people." };
  const parsed = parseForm(inviteSchema, formData);
  if (!parsed.ok) return { error: parsed.error };
  const { email, role } = parsed.data;

  const supabase = await createSupabaseServerClient();
  const { data: existing } = await supabase.rpc("company_members");
  if ((existing as { email: string }[] | null)?.some((m) => m.email.toLowerCase() === email)) {
    return { error: `${email} is already in ${member.company.name}.`, email };
  }

  const { data, error } = await supabase
    .from("invitations")
    .insert({ company_id: member.company.id, email, role, invited_by: member.userId })
    .select("token")
    .single();
  if (error) {
    if (error.code === "23505") {
      return { error: `${email} already has an open invitation; copy its link below.`, email };
    }
    return { error: `Could not create the invitation: ${error.message}`, email };
  }
  revalidatePath("/team");
  return {
    message: `Invitation for ${email} as ${role}. Send them this link; it works for 14 days, once, and only for that email address.`,
    link: await joinLink(data.token),
  };
}

export async function revokeInvitation(id: string): Promise<void> {
  const supabase = await createSupabaseServerClient();
  await supabase.from("invitations").delete().eq("id", id);
  revalidatePath("/team");
}

export async function changeRole(memberId: string, role: string): Promise<{ error?: string }> {
  if (!(ROLES as readonly string[]).includes(role)) return { error: "Unknown role." };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("set_member_role", { member: memberId, new_role: role });
  revalidatePath("/team");
  return error ? { error: error.message } : {};
}

export async function removeMember(memberId: string): Promise<{ error?: string }> {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("remove_member", { member: memberId });
  revalidatePath("/team");
  return error ? { error: error.message } : {};
}

