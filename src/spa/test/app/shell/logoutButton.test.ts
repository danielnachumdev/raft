import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = join(dirname(fileURLToPath(import.meta.url)), "../../../src/app");

describe("LogoutButton", () => {
  it("wires oauth/password logout paths through the account menu", () => {
    const logout = readFileSync(join(root, "LogoutButton.tsx"), "utf8");
    const session = readFileSync(join(root, "useDashboardSession.ts"), "utf8");
    const userMenu = readFileSync(join(root, "UserMenu.tsx"), "utf8");
    const shell = readFileSync(join(root, "AppShell.tsx"), "utf8");
    expect(session).toMatch(/\/api\/dashboard\/session/);
    expect(session).toMatch(/kind === "navigate"/);
    expect(session).toMatch(/kind === "post"/);
    expect(logout).toMatch(/dashboard-logout/);
    expect(userMenu).toMatch(/LogoutButton/);
    expect(userMenu).toMatch(/dashboard-identity/);
    expect(shell).toMatch(/UserMenu/);
  });
});
