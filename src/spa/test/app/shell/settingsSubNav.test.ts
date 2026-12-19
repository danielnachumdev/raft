import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = join(dirname(fileURLToPath(import.meta.url)), "../../../src/app");

describe("SettingsSubNav", () => {
  it("mounts under the top bar and lists settings hub sections", () => {
    const sub = readFileSync(join(root, "SettingsSubNav.tsx"), "utf8");
    const shell = readFileSync(join(root, "AppShell.tsx"), "utf8");
    const layout = readFileSync(
      join(root, "../features/settings/SettingsSectionNav.tsx"),
      "utf8",
    );
    expect(shell).toMatch(/SettingsSubNav/);
    expect(sub).toMatch(/SETTINGS_SECTIONS/);
    expect(sub).toMatch(/settings-subnav/);
    expect(sub).toMatch(/Settings pages/);
    expect(layout).not.toMatch(/Related pages/);
    expect(layout).not.toMatch(/SETTINGS_RELATED_PAGES/);
  });
});
