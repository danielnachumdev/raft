import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const spa = join(dirname(fileURLToPath(import.meta.url)), "../../../src");

describe("settings hub cohesion", () => {
  it("raises sticky chrome height when the settings sub-header is open", () => {
    const shell = readFileSync(join(spa, "app/AppShell.tsx"), "utf8");
    const css = readFileSync(join(spa, "app/AppShell.css"), "utf8");
    const tokens = readFileSync(join(spa, "styles/tokens.css"), "utf8");
    expect(shell).toMatch(/dataset\.settingsHub/);
    expect(css).toMatch(/body\[data-settings-hub\]/);
    expect(tokens).toMatch(/--settings-subnav-height/);
    expect(tokens).toMatch(/--topbar-brand-height/);
  });

  it("keeps draft Save on SaveBar only for General / RBAC / Firewall", () => {
    const settings = readFileSync(
      join(spa, "features/settings/SettingsPage.tsx"),
      "utf8",
    );
    const rbac = readFileSync(
      join(spa, "features/rbac/RbacSettingsPage.tsx"),
      "utf8",
    );
    const firewall = readFileSync(
      join(spa, "features/firewall/FirewallPanel.tsx"),
      "utf8",
    );
    expect(settings).toMatch(/title="General"/);
    expect(settings).toMatch(/settings-save-bar/);
    expect(settings).not.toMatch(/id="settings-save"/);
    expect(rbac).toMatch(/rbac-save-bar/);
    expect(rbac).not.toMatch(/id="rbac-save"/);
    expect(rbac).toMatch(/SettingsFormSkeleton/);
    expect(firewall).not.toMatch(/id="firewall-save"/);
    expect(firewall).toMatch(/firewall-dirty/);
  });

  it("shares ModeSwitch for form/YAML editors", () => {
    const mode = readFileSync(join(spa, "shared/chrome/ModeSwitch.tsx"), "utf8");
    const settings = readFileSync(
      join(spa, "features/settings/SettingsPage.tsx"),
      "utf8",
    );
    const rbac = readFileSync(
      join(spa, "features/rbac/RbacSettingsPage.tsx"),
      "utf8",
    );
    expect(mode).toMatch(/export function ModeSwitch/);
    expect(settings).toMatch(/from "..\/..\/shared\/chrome\/ModeSwitch"/);
    expect(rbac).toMatch(/from "..\/..\/shared\/chrome\/ModeSwitch"/);
  });
});
