import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  TEMPORARY_OVERRIDE_TITLE,
  temporaryOverrideLead,
  temporaryOverrideSavedMessage,
  temporaryTipsDismissMessage,
  unsavedTemporaryOverrideMessage,
} from "../../../src/shared/gitops/temporaryOverrideMessages.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "../../..");

describe("temporaryOverrideMessages", () => {
  it("keeps temporary-change copy free of paths and sync how-to", () => {
    expect(TEMPORARY_OVERRIDE_TITLE).toBe("Temporary changes");
    for (const doc of [
      "settings.yaml",
      "firewall.yaml",
      "alerts.yaml",
      "notifications.yaml",
      "rbac.yaml",
    ] as const) {
      const lead = temporaryOverrideLead(doc);
      expect(lead).toMatch(/this host only/i);
      expect(lead).not.toMatch(/host\//);
      expect(lead).not.toMatch(/GitOps/);
      expect(lead).not.toMatch(/\.yaml/);
      const saved = temporaryOverrideSavedMessage(doc);
      expect(saved).toMatch(/Saved/i);
      expect(saved).not.toMatch(/host\//);
      expect(saved).not.toMatch(/GitOps/);
    }
    expect(unsavedTemporaryOverrideMessage()).toBe("Unsaved changes");
  });

  it("tip dismiss is a short status with no config keys", () => {
    const msg = temporaryTipsDismissMessage("firewall.yaml");
    expect(msg).toMatch(/Tip dismissed/i);
    expect(msg).not.toMatch(/disable_tips/);
    expect(msg).not.toMatch(/host\//);
    expect(msg).not.toMatch(/GitOps/);
  });
});

describe("temporary-override wiring", () => {
  it("settings keep the page-level banner and override save copy", () => {
    const page = readFileSync(join(root, "src/features/settings/SettingsPage.tsx"), "utf8");
    const editor = readFileSync(
      join(root, "src/features/settings/useSettingsEditor.ts"),
      "utf8",
    );
    expect(page).toMatch(/TemporaryOverrideBanner/);
    expect(page).toMatch(/doc="settings\.yaml"/);
    expect(page).toMatch(/unsavedTemporaryOverrideMessage/);
    expect(editor).toMatch(/temporaryOverrideSavedMessage\("settings\.yaml"\)/);
  });

  it("firewall, alerts, and notifications share the banner + save warning", () => {
    const firewall = readFileSync(
      join(root, "src/features/firewall/FirewallPanel.tsx"),
      "utf8",
    );
    const alerts = readFileSync(
      join(root, "src/features/alerts/AlertsSettingsPage.tsx"),
      "utf8",
    );
    const notifications = readFileSync(
      join(root, "src/features/notifications/NotificationsSettingsPage.tsx"),
      "utf8",
    );
    expect(firewall).toMatch(/TemporaryOverrideBanner/);
    expect(firewall).not.toMatch(/DisableTipsCopyHint/);
    expect(firewall).toMatch(/firewall\.yaml/);
    expect(alerts).toMatch(/TemporaryOverrideBanner/);
    expect(alerts).not.toMatch(/DisableTipsCopyHint/);
    expect(alerts).toMatch(/alerts\.yaml/);
    expect(notifications).toMatch(/TemporaryOverrideBanner/);
    expect(notifications).toMatch(/notifications\.yaml/);
  });

  it("rbac keeps the page-level banner and override save copy", () => {
    const page = readFileSync(
      join(root, "src/features/rbac/RbacSettingsPage.tsx"),
      "utf8",
    );
    const editor = readFileSync(
      join(root, "src/features/rbac/useRbacEditor.ts"),
      "utf8",
    );
    expect(page).toMatch(/TemporaryOverrideBanner/);
    expect(page).toMatch(/doc="rbac\.yaml"/);
    expect(page).toMatch(/unsavedTemporaryOverrideMessage/);
    expect(editor).toMatch(/temporaryOverrideSavedMessage\("rbac\.yaml"\)/);
  });

  it("inspection firewall apply/remove warn temporary override", () => {
    const src = readFileSync(
      join(root, "src/features/service/httpRequests/InspectionFirewallActions.tsx"),
      "utf8",
    );
    expect(src).toMatch(/temporaryOverrideSavedMessage\("firewall\.yaml"\)/);
    expect(src).not.toMatch(/toast\.good\(/);
  });

  it("GitHub OAuth setup warns temporary override on settings.yaml", () => {
    const src = readFileSync(
      join(root, "src/features/deploy/oauth/OauthSetupPanel.tsx"),
      "utf8",
    );
    expect(src).toMatch(/TemporaryOverrideBanner/);
    expect(src).toMatch(/doc="settings\.yaml"/);
    expect(src).toMatch(/temporaryOverrideSavedMessage\("settings\.yaml"\)/);
  });
});
