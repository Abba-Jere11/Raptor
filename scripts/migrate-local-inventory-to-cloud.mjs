/**
 * Copy local inventory (vehicles + photos) to the cloud project in .env.local.
 * Usage: node scripts/migrate-local-inventory-to-cloud.mjs <cloud-db-password>
 */
import { createClient } from "@supabase/supabase-js";
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import pg from "pg";

function loadEnvLocal() {
  const path = resolve(process.cwd(), ".env.local");
  if (!existsSync(path)) return;
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
}

loadEnvLocal();

const localUrl = "http://127.0.0.1:54321";
const localKey =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";
const cloudUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const cloudKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const dbPassword = process.argv[2];

if (!cloudUrl?.includes("supabase.co") || !cloudKey) {
  console.error("Cloud keys missing from .env.local");
  process.exit(1);
}
if (!dbPassword) {
  console.error("Usage: node scripts/migrate-local-inventory-to-cloud.mjs <cloud-db-password>");
  process.exit(1);
}

const local = createClient(localUrl, localKey, { auth: { persistSession: false, autoRefreshToken: false } });
const cloud = createClient(cloudUrl, cloudKey, { auth: { persistSession: false, autoRefreshToken: false } });

const STAFF = [
  { id: "11111111-1111-1111-1111-111111111111", email: "ceo@raptors.test", password: "Test-CEO-2026!", name: "CEO", role: "ceo" },
  { id: "22222222-2222-2222-2222-222222222222", email: "admin@raptors.test", password: "Test-Admin-2026!", name: "Administrator 01", role: "administrator" },
];

async function ensureStaff() {
  for (const person of STAFF) {
    const existing = await cloud.auth.admin.getUserById(person.id);
    if (!existing.data?.user) {
      const created = await cloud.auth.admin.createUser({
        id: person.id,
        email: person.email,
        password: person.password,
        email_confirm: true,
        user_metadata: { name: person.name },
      });
      if (created.error) throw new Error(`auth ${person.email}: ${created.error.message}`);
      console.log(`Created auth user ${person.email}`);
    } else {
      console.log(`Auth user exists ${person.email}`);
    }
    const { error } = await cloud.from("staff_users").upsert({
      id: person.id,
      email: person.email,
      name: person.name,
      role: person.role,
      status: "active",
    });
    if (error) throw new Error(`staff ${person.email}: ${error.message}`);
  }
}

async function withCloudDb(fn) {
  const client = new pg.Client({
    connectionString: `postgresql://postgres:${encodeURIComponent(dbPassword)}@db.ercyarmzrljdxappssrr.supabase.co:5432/postgres`,
    ssl: { rejectUnauthorized: false },
    connectionTimeoutMillis: 60000,
  });
  await client.connect();
  try {
    return await fn(client);
  } finally {
    await client.end();
  }
}

async function copyVehiclesAndRows() {
  const { data: vehicles, error: vErr } = await local.from("vehicles").select("*").order("created_at");
  if (vErr) throw new Error(vErr.message);
  const { data: media, error: mErr } = await local.from("vehicle_media").select("*");
  if (mErr) throw new Error(mErr.message);
  const { data: approvals, error: aErr } = await local.from("approval_requests").select("*");
  if (aErr) throw new Error(aErr.message);

  console.log(`Local: ${vehicles.length} vehicles, ${media.length} media, ${approvals.length} approvals`);

  await withCloudDb(async (client) => {
    await client.query("BEGIN");
    await client.query("SELECT set_config('raptors.allow_consequential_edit', 'on', true)");

    for (const v of vehicles) {
      const draft = { ...v, status: "draft", approved_by: null, approved_at: null };
      const cols = Object.keys(draft);
      const vals = cols.map((c) => draft[c]);
      const placeholders = cols.map((_, i) => `$${i + 1}`);
      await client.query(
        `INSERT INTO vehicles (${cols.map((c) => `"${c}"`).join(",")})
         VALUES (${placeholders.join(",")})
         ON CONFLICT (id) DO NOTHING`,
        vals,
      );

      // Restore final published state in one allowed update.
      await client.query(
        `UPDATE vehicles SET
           status = $2,
           approved_by = $3,
           approved_at = $4,
           version = $5,
           updated_at = $6,
           description = $7,
           features = $8,
           price_cents = $9,
           slug = $10
         WHERE id = $1`,
        [
          v.id,
          v.status,
          v.approved_by,
          v.approved_at,
          v.version,
          v.updated_at,
          v.description,
          v.features,
          v.price_cents,
          v.slug,
        ],
      );
      console.log(`Upserted ${v.stock_number}`);
    }

    for (const row of media) {
      const cols = Object.keys(row);
      const vals = cols.map((c) => row[c]);
      const placeholders = cols.map((_, i) => `$${i + 1}`);
      await client.query(
        `INSERT INTO vehicle_media (${cols.map((c) => `"${c}"`).join(",")})
         VALUES (${placeholders.join(",")})
         ON CONFLICT (id) DO NOTHING`,
        vals,
      );
    }
    console.log(`Inserted ${media.length} media rows`);

    for (const row of approvals) {
      const cols = Object.keys(row);
      const vals = cols.map((c) => row[c]);
      const placeholders = cols.map((_, i) => `$${i + 1}`);
      await client.query(
        `INSERT INTO approval_requests (${cols.map((c) => `"${c}"`).join(",")})
         VALUES (${placeholders.join(",")})
         ON CONFLICT (id) DO NOTHING`,
        vals,
      );
    }
    console.log(`Inserted ${approvals.length} approval rows`);

    await client.query("COMMIT");
  });
}

async function copyStorage() {
  const { data: media, error } = await local.from("vehicle_media").select("*");
  if (error) throw new Error(error.message);
  console.log(`Copying storage for ${media.length} media rows…`);

  async function copyObject(bucket, path) {
    if (!path) return;
    const downloaded = await local.storage.from(bucket).download(path);
    if (downloaded.error || !downloaded.data) {
      console.warn(`skip download ${bucket}/${path}: ${downloaded.error?.message ?? "empty"}`);
      return;
    }
    const buffer = Buffer.from(await downloaded.data.arrayBuffer());
    const uploaded = await cloud.storage.from(bucket).upload(path, buffer, {
      contentType: bucket === "media-renditions" ? "image/webp" : undefined,
      upsert: true,
    });
    if (uploaded.error) console.warn(`skip upload ${bucket}/${path}: ${uploaded.error.message}`);
    else process.stdout.write(".");
  }

  for (const row of media) {
    if (row.kind === "photo" || row.kind === "spin") {
      await copyObject("media-originals", row.original_path);
      await copyObject("media-renditions", row.rendition_path);
      await copyObject("media-renditions", row.thumb_path);
    } else if (row.kind === "document") {
      await copyObject("media-documents", row.original_path);
      if (row.rendition_path) await copyObject("media-renditions", row.rendition_path);
      if (row.thumb_path) await copyObject("media-renditions", row.thumb_path);
    }
  }
  console.log("\nStorage copy finished.");
}

await ensureStaff();
await copyVehiclesAndRows();
await copyStorage();

const check = await cloud.from("vehicles").select("stock_number,year,make,model,status").order("stock_number");
if (check.error) throw new Error(check.error.message);
console.log("Cloud vehicles:");
for (const row of check.data ?? []) {
  console.log(`  ${row.stock_number} ${row.year} ${row.make} ${row.model} (${row.status})`);
}
