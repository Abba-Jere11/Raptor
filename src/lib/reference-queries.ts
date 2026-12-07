import type { FormReferenceCategory, FormReferenceValue } from "@/lib/db/types";
import { createClient } from "@/lib/supabase/server";

export async function loadActiveReferences(categories: FormReferenceCategory[]) {
  const supabase = await createClient();
  const values: FormReferenceValue[] = [];
  const pageSize = 1000;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase.from("form_reference_values").select("*")
      .in("category", categories).eq("active", true).order("name").order("id").range(offset, offset + pageSize - 1);
    if (error) throw new Error(`Could not load approved reference values: ${error.message}`);
    values.push(...data);
    if (data.length < pageSize) break;
  }
  return values;
}

export async function loadReferenceValues() {
  const supabase = await createClient();
  const values: FormReferenceValue[] = [];
  const usage = new Map<string, number>();
  const pageSize = 1000;

  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase.from("form_reference_values").select("*")
      .order("category").order("name").order("id").range(offset, offset + pageSize - 1);
    if (error) throw new Error(`Could not load reference values: ${error.message}`);
    values.push(...data);
    if (data.length < pageSize) break;
  }
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase.rpc("form_reference_usage_all", {})
      .order("id").range(offset, offset + pageSize - 1);
    if (error) throw new Error(`Could not load reference usage: ${error.message}`);
    for (const row of data) usage.set(row.id, row.usage_count);
    if (data.length < pageSize) break;
  }
  return values.map((value) => {
    const count = usage.get(value.id);
    if (count === undefined) throw new Error("Could not verify usage for a reference value. Reload and try again.");
    return { ...value, usage: count };
  });
}
