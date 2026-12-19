import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { DASHBOARD_DOCUMENT_TITLE } from "../../../src/shared/api/status.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "../../..");

describe("dashboard document title", () => {
  it("is always exactly Raft", () => {
    expect(DASHBOARD_DOCUMENT_TITLE).toBe("Raft");
  });

  it("hardcodes the title in index.html and status/service pages", () => {
    const index = readFileSync(join(root, "index.html"), "utf8");
    const dashboard = readFileSync(
      join(root, "src/app/Dashboard.tsx"),
      "utf8",
    );
    const service = readFileSync(
      join(root, "src/features/service/ServicePage.tsx"),
      "utf8",
    );
    const statusApi = readFileSync(
      join(root, "src/shared/api/status.ts"),
      "utf8",
    );
    expect(index).toMatch(/<title>Raft<\/title>/);
    expect(dashboard).toMatch(/DASHBOARD_DOCUMENT_TITLE/);
    expect(dashboard).not.toMatch(/Host <code>/);
    expect(service).toMatch(/DASHBOARD_DOCUMENT_TITLE/);
    expect(service).not.toMatch(/raft - \$\{/);
    expect(statusApi).not.toMatch(/documentTitleForHost/);
  });
});
