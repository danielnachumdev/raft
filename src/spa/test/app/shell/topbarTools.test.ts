import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = join(dirname(fileURLToPath(import.meta.url)), "../../../src/app");

describe("topbar tools", () => {
  it("keeps Settings gear as the rightmost tool without a hamburger menu", () => {
    const shell = readFileSync(join(root, "AppShell.tsx"), "utf8");
    const css = readFileSync(join(root, "AppShell.css"), "utf8");
    expect(shell).not.toMatch(/MobileNav/);
    expect(shell).not.toMatch(/nav-menu-toggle/);
    expect(shell).toMatch(/SETTINGS_NAV\.id/);
    expect(shell).toMatch(/<UserMenu \/>/);
    const userMenuAt = shell.indexOf("<UserMenu />");
    const settingsAt = shell.indexOf("id={SETTINGS_NAV.id}");
    expect(userMenuAt > 0 && settingsAt > userMenuAt).toBeTruthy();
    expect(css).not.toMatch(/\.topbar-nav\s*\{\s*display:\s*none/);
    expect(css).not.toMatch(/data-mobile-nav-open/);
  });
});
