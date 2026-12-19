import { describe, expect, it } from "vitest";
import type { SettingsDocument, SettingsSection } from "../../../src/features/settings/settingsApi.ts";
import {
  applySectionEnabled,
  enabledMapFromSections,
  validateEnabledSections,
} from "../../../src/features/settings/sectionEnablement.ts";

function settingsDoc(overrides: Partial<SettingsDocument> = {}): SettingsDocument {
  return {
    logging: {
      dir: "/tmp/raft",
      file: "raft.log",
      level: "INFO",
      retentionMaxAgeDays: 7,
      retentionMaxBytes: 1,
    },
    edge: { http: 80, https: 443, streams: [] },
    healing: {
      enabled: true,
      intervalSeconds: 30,
      timeoutSeconds: 5,
      failThreshold: 3,
      cooldownSeconds: 60,
      maxRestarts: 3,
      escalateAfterRestarts: 5,
    },
    metrics: {
      intervalSeconds: 15,
      timeoutSeconds: 5,
      batchSize: 10,
      flushSeconds: 5,
      retentionMaxAgeDays: 7,
      retentionMaxBytes: 1,
    },
    serviceLogs: {
      enabled: true,
      intervalSeconds: 15,
      timeoutSeconds: 5,
      retentionMaxAgeDays: 7,
      retentionMaxBytes: 1,
      includeEdge: true,
    },
    acme: {
      email: "ops@example.com",
      directory: "https://example.com/acme",
      renewDaysBeforeExpiry: 30,
      challenge: "http-01",
    },
    github: {
      clientId: "cid",
      clientSecret: "***",
      sessionTtlSeconds: 3600,
    },
    notifications: { enabled: true, channels: [] },
    alerts: { enabled: true, intervalSeconds: 30, timeoutSeconds: 5 },
    dashboard: {
      enabled: true,
      port: 8787,
      publicHost: null,
      tls: "off",
      auth: {
        mode: "password",
        passwordHash: "***",
        verifyUrl: null,
        signInUrl: null,
        identityHeader: "X-User",
        oauth: {
          provider: "github",
          redirectPath: "/oauth",
          allowlistFile: "allow.txt",
          issuerUrl: null,
        },
      },
    },
    ...overrides,
  };
}

describe("section enablement", () => {
  it("maps section flags and toggles nested enabled fields", () => {
    const sections: SettingsSection[] = [
      { key: "healing", title: "Healing", kind: "flag", enabled: true, source: "healing.enabled" },
      { key: "acme", title: "ACME", kind: "derived", enabled: false, source: "acme.email" },
    ];
    expect(enabledMapFromSections(sections)).toEqual({
      healing: true,
      acme: false,
    });
    const doc = settingsDoc();
    expect(applySectionEnabled(doc, "healing", false).healing.enabled).toBe(false);
    expect(applySectionEnabled(doc, "serviceLogs", false).serviceLogs.enabled).toBe(false);
    expect(applySectionEnabled(doc, "notifications", false).notifications.enabled).toBe(false);
    expect(applySectionEnabled(doc, "alerts", false).alerts.enabled).toBe(false);
    expect(applySectionEnabled(doc, "dashboard", false).dashboard.enabled).toBe(false);
    expect(applySectionEnabled(doc, "unknown", true)).toBe(doc);
  });

  it("clears ACME and GitHub secrets when those sections are disabled", () => {
    const doc = settingsDoc();
    expect(applySectionEnabled(doc, "acme", false).acme.email).toBe(null);
    expect(applySectionEnabled(doc, "acme", true)).toBe(doc);
    const githubOff = applySectionEnabled(doc, "github", false);
    expect(githubOff.github.clientId).toBe(null);
    expect(githubOff.github.clientSecret).toBe(null);
    expect(applySectionEnabled(doc, "github", true)).toBe(doc);
  });

  it("validates enabled ACME, GitHub, and public dashboard auth", () => {
    const doc = settingsDoc();
    expect(validateEnabledSections(doc, {})).toBe(null);
    expect(
      validateEnabledSections(
        settingsDoc({ acme: { ...doc.acme, email: "  " } }),
        { acme: true },
      ),
    ).toMatch(/acme.email/);
    expect(
      validateEnabledSections(
        settingsDoc({ github: { ...doc.github, clientId: "" } }),
        { github: true },
      ),
    ).toMatch(/clientId/);
    expect(
      validateEnabledSections(
        settingsDoc({
          dashboard: {
            ...doc.dashboard,
            publicHost: "dash.example.com",
            auth: { ...doc.dashboard.auth, mode: "none" },
          },
        }),
        { dashboard: true },
      ),
    ).toMatch(/auth.mode/);
  });
});
