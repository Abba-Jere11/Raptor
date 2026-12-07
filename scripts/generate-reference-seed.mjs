import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { parse } from "csv-parse/sync";

const readCsv = (file) => parse(readFileSync(resolve(file), "utf8"), {
  bom: true,
  columns: true,
  skip_empty_lines: true,
});
const split = (value) => value ? value.split("|").map((part) => part.trim()).filter(Boolean) : [];
const countryRows = readCsv("raptors_countries_ports_catalogue.csv");
const vehicleRows = readCsv("raptors_vehicle_make_model_catalogue.csv");
const countries = new Map();
const makes = new Map();
const ports = [];
const models = [];
const identities = new Set();
function addIdentity(category, key) {
  const identity = `${category}:${key}`;
  if (identities.has(identity)) throw new Error(`Duplicate source identity: ${identity}`);
  identities.add(identity);
}
for (const row of countryRows) {
  const key = `iso:${row.country_iso2}`;
  const previous = countries.get(key);
  if (previous && previous.name !== row.country) throw new Error(`Conflicting country name for ${key}`);
  if (!previous) countries.set(key, {
    category: "country", source_key: key, name: row.country, aliases: [],
    metadata: { source: "supplied country and port catalogue", iso2: row.country_iso2 },
  });
  if (row.port_name) {
    const portKey = `${key}:${row.port_name.trim().toLocaleLowerCase("en-US")}`;
    addIdentity("port", portKey);
    ports.push({ category: "port", source_key: portKey, parent_source_key: key, name: row.port_name, aliases: [], metadata: row });
  }
}
for (const row of vehicleRows) {
  const key = `vehiclesdb:${row.make_slug}`;
  const previous = makes.get(key);
  if (!previous) makes.set(key, {
    category: "make", source_key: key, name: row.make_name, aliases: [],
    metadata: { source: "VehiclesDB", release: "2026.12.0", slug: row.make_slug },
  });
  else if (previous.name !== row.make_name && !previous.aliases.includes(row.make_name)) previous.aliases.push(row.make_name);
  const modelKey = `${key}/${row.model_slug}`;
  addIdentity("model", modelKey);
  models.push({
    category: "model", source_key: modelKey, parent_source_key: key, name: row.model_name,
    aliases: split(row.aliases), metadata: { source: "VehiclesDB", release: "2026.12.0", ...row },
  });
}
const values = [...countries.values(), ...makes.values(), ...ports, ...models];
const summary = { countries: countries.size, ports: ports.length, blankPortRows: countryRows.length - ports.length,
  makes: makes.size, models: models.length };
if (summary.countries !== 249 || summary.ports !== 416 || summary.blankPortRows !== 105 ||
    summary.makes !== 320 || summary.models !== 6040) throw new Error(`Unexpected source counts: ${JSON.stringify(summary)}`);

if (process.argv.length === 2 || process.argv[2] === "--check") {
  console.log(JSON.stringify(summary, null, 2));
} else if (process.argv.length === 4 && process.argv[2] === "--output") {
  const output = resolve(process.argv[3]);
  const literal = (value) => {
    const text = JSON.stringify(value);
    let tag = "$raptors$";
    while (text.includes(tag)) tag = `$raptors${tag.length}$`;
    return `${tag}${text}${tag}::jsonb`;
  };
  const sql = ["BEGIN;"];
  for (let i = 0; i < values.length; i += 100) {
    sql.push(`SELECT public.import_reference_catalogue(${literal(values.slice(i, i + 100))});`);
  }
  sql.push("COMMIT;", "");
  writeFileSync(output, sql.join("\n"), { encoding: "utf8", flag: "wx" });
  console.log(`Prepared ${output}; no database connection was made.`);
  console.log(JSON.stringify(summary, null, 2));
} else {
  throw new Error("Usage: node scripts\\generate-reference-seed.mjs [--check | --output <new-file.sql>]");
}
