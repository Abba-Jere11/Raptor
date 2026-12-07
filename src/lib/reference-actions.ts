"use server";

import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/auth";
import { referenceCategory } from "@/lib/reference-data";
import { routes } from "@/lib/routes";
import { createClient } from "@/lib/supabase/server";

export type ReferenceActionState = { error?: string; ok?: string };

function refresh() {
  revalidatePath(routes.admin.references);
  revalidatePath(routes.ceo.references);
}

function friendly(message: string) {
  return /duplicate|unique/i.test(message) ? "That value already exists in this category." : message;
}

export async function addReference(_state: ReferenceActionState, form: FormData): Promise<ReferenceActionState> {
  await requireStaff(["ceo", "administrator"]);
  const category = referenceCategory(String(form.get("category") ?? ""));
  const name = String(form.get("name") ?? "").trim();
  const parentId = String(form.get("parent_id") ?? "").trim();
  if (!category) return { error: "Choose a reference category." };
  if (!name || name.length > 120) return { error: "Enter a value of up to 120 characters." };
  if (category.parent && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(parentId)) {
    return { error: "Choose an active parent value." };
  }
  const supabase = await createClient();
  const { error } = await supabase.from("form_reference_values").insert({
    category: category.value,
    name,
    parent_id: category.parent ? parentId : null,
    active: true,
  });
  if (error) return { error: friendly(error.message) };
  refresh();
  return { ok: "Reference value added." };
}

export async function updateReference(id: string, _state: ReferenceActionState, form: FormData): Promise<ReferenceActionState> {
  await requireStaff(["ceo", "administrator"]);
  const name = String(form.get("name") ?? "").trim();
  const status = String(form.get("status") ?? "");
  if (!name || name.length > 120) return { error: "Enter a value of up to 120 characters." };
  if (status !== "active" && status !== "inactive") return { error: "Choose a valid status." };
  const update: { name: string; active: boolean; aliases?: string[] } = { name, active: status === "active" };
  if (form.has("aliases")) {
    const aliases = String(form.get("aliases") ?? "").split(/\r?\n/).map((alias) => alias.trim()).filter(Boolean);
    if (aliases.length > 50 || aliases.some((alias) => Array.from(alias).length > 120)) {
      return { error: "Enter at most 50 aliases, each up to 120 characters." };
    }
    if (new Set(aliases.map((alias) => alias.toLocaleLowerCase())).size !== aliases.length) {
      return { error: "Remove duplicate aliases." };
    }
    update.aliases = aliases;
  }
  const supabase = await createClient();
  const { error } = await supabase.from("form_reference_values")
    .update(update)
    .eq("id", id)
    .select("id")
    .single();
  if (error) return { error: friendly(error.message) };
  refresh();
  return { ok: "Reference value saved." };
}
