import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { versionChromeText } from "../../../src/shared/api/status.ts";

const shellRoot = join(dirname(fileURLToPath(import.meta.url)), "../../../src/app");

describe("versionChromeText", () => {
  it("prefers label over packaging semver without a v prefix for git refs", () => {
    expect(versionChromeText({
        package: "0.1.0",
        line: "raft 0.1.0 (git main@abc1234)",
        label: "main@abc1234",
      })).toBe("main@abc1234");
  });

  it("prefixes semver labels and the package fallback with v", () => {
    expect(versionChromeText({ package: "0.12.7", line: "raft 0.12.7" })).toBe("v0.12.7");
    expect(versionChromeText({ package: "0.12.7", line: "raft 0.12.7", label: "0.12.7" })).toBe("v0.12.7");
  });
});

describe("AppShell version chrome", () => {
  it("renders versionChromeText for the top-bar badge", () => {
    const src = readFileSync(join(shellRoot, "AppShell.tsx"), "utf8");
    expect(src).toMatch(/versionChromeText/);
    expect(src).toMatch(/raft-version/);
  });

  it("links the badge to version.url when present", () => {
    const src = readFileSync(join(shellRoot, "AppShell.tsx"), "utf8");
    expect(src).toMatch(/version\.url/);
    expect(src).toMatch(/topbar-version--link/);
    expect(src).toMatch(/target="_blank"/);
  });
});
