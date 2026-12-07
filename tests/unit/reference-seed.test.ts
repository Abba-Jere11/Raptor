import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmdirSync, unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

describe("reference seed generator", () => {
  it("prepares the supplied source counts and preserves source identities", () => {
    const directory = mkdtempSync(join(tmpdir(), "raptors-reference-seed-"));
    const output = join(directory, "seed.sql");
    try {
      execFileSync(process.execPath, ["scripts/generate-reference-seed.mjs", "--output", output], { encoding: "utf8" });
      const sql = readFileSync(output, "utf8");
      expect(sql).toContain('"source_key":"vehiclesdb:auto-union"');
      expect(sql).toContain('"aliases":["Auto-Union"]');
      expect(sql).toContain('"source_key":"iso:NG:tin can island"');
      expect(sql.match(/SELECT public\.import_reference_catalogue/g)).toHaveLength(71);
      expect(sql).not.toContain("form_reference_version_examples");
      expect(() => execFileSync(process.execPath, ["scripts/generate-reference-seed.mjs", "--output", output], { stdio: "pipe" })).toThrow();
    } finally {
      if (existsSync(output)) unlinkSync(output);
      rmdirSync(directory);
    }
  });
});
