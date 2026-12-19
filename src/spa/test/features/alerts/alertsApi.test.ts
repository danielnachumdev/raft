import { afterEach, describe, expect, it } from "vitest";
import { appResourceCache } from "../../../src/shared/cache/index.ts";
import type { AlertRule } from "../../../src/features/alerts/alertsHelpers.ts";
import {
  applyAlertRecommendation,
  createAlertRule,
  deleteAlertRule,
  dismissAlertRecommendation,
  dryRunAlertRule,
  exportAlertRules,
  fetchAlertCatalog,
  fetchAlertRecommendations,
  fetchAlertRules,
  fetchAlertStatus,
  importAlertRules,
  replaceAlertRule,
  setAlertRuleEnabled,
  testAlertRule,
} from "../../../src/features/alerts/alertsApi.ts";
import {
  installJsonFetch,
  jsonResponse,
  textResponse,
} from "../../helpers/jsonFetch.ts";

const rule: AlertRule = {
  id: "demo-api-down",
  name: "demo-api down",
  enabled: true,
  severity: "error",
  description: "",
  for: "1m",
  cooldown: "15m",
  repeatEvery: "0s",
  notifyOnRecovery: true,
  noData: "keep",
  channelIds: [],
  condition: {
    signal: "control.container_status",
    select: { target: "demo-api" },
    kind: "state",
    params: { match: "notIn", values: ["running"] },
  },
};

let restore: (() => void) | undefined;

afterEach(() => {
  restore?.();
  restore = undefined;
  appResourceCache.clear();
});

describe("alerts read APIs", () => {
  it("loads rules, catalog, status, export, and recommendations", async () => {
    const mock = installJsonFetch((url) => {
      if (url === "/api/alerts/rules") {
        return jsonResponse({ version: 1, rules: [rule] });
      }
      if (url === "/api/alerts/catalog") {
        return jsonResponse({ sources: [], kinds: [], severities: [], noData: [], limits: {} });
      }
      if (url === "/api/alerts/status") {
        return jsonResponse({ enabled: true, rules: {}, instances: [] });
      }
      if (url === "/api/alerts/export") {
        return jsonResponse({ version: 1, rules: [rule] });
      }
      if (url === "/api/alerts/recommendations") {
        return jsonResponse({
          recommendations: [{ id: "rec-1", kind: "cpu", title: "CPU", summary: "high", rule }],
        });
      }
      throw new Error(url);
    });
    restore = mock.restore;
    expect((await fetchAlertRules()).rules[0]?.id).toBe("demo-api-down");
    await fetchAlertCatalog();
    await fetchAlertStatus();
    expect((await exportAlertRules()).version).toBe(1);
    expect((await fetchAlertRecommendations())[0]?.id).toBe("rec-1");
  });
});

describe("alerts mutation APIs", () => {
  it("creates, replaces, toggles, tests, dry-runs, imports, and deletes", async () => {
    const mock = installJsonFetch((url, init) => {
      const method = (init?.method ?? "GET").toUpperCase();
      if (url === "/api/alerts/rules" && method === "POST") return jsonResponse(rule);
      if (url === "/api/alerts/rules/demo-api-down" && method === "PUT") {
        return jsonResponse(rule);
      }
      if (url.endsWith("/enabled") && method === "POST") return jsonResponse(rule);
      if (url.endsWith("/test") && method === "POST") {
        return jsonResponse({ ok: true, message: "sent" });
      }
      if (url === "/api/alerts/dry-run") {
        return jsonResponse({ ruleId: rule.id, evaluatedAt: "t", error: null, subjects: [] });
      }
      if (url === "/api/alerts/import") return jsonResponse({ ok: true });
      if (url === "/api/alerts/rules/demo-api-down" && method === "DELETE") {
        return jsonResponse({ ok: true });
      }
      throw new Error(`${url} ${method}`);
    });
    restore = mock.restore;
    expect(await createAlertRule(rule)).toEqual(rule);
    expect(await replaceAlertRule(rule.id, rule)).toEqual(rule);
    expect(await setAlertRuleEnabled(rule.id, false)).toEqual(rule);
    expect(await testAlertRule(rule.id)).toEqual({ ok: true, message: "sent" });
    expect((await dryRunAlertRule({ ruleId: rule.id })).ruleId).toBe(rule.id);
    await importAlertRules({ version: 1, rules: [rule] }, false);
    await deleteAlertRule(rule.id);
  });

  it("dismisses and applies recommendations", async () => {
    const mock = installJsonFetch((url, init) => {
      if (url.endsWith("/dismiss") && init?.method === "POST") {
        return jsonResponse({ recommendations: [] });
      }
      if (url.endsWith("/apply") && init?.method === "POST") {
        return jsonResponse({ rule, recommendations: [] });
      }
      throw new Error(url);
    });
    restore = mock.restore;
    expect(await dismissAlertRecommendation("rec-1")).toEqual([]);
    expect((await applyAlertRecommendation("rec-1")).rule.id).toBe(rule.id);
  });

  it("throws detail or a status fallback", async () => {
    const detailed = installJsonFetch(() =>
      jsonResponse({ detail: "alerts off" }, 403),
    );
    restore = detailed.restore;
    await expect(fetchAlertStatus()).rejects.toThrow("alerts off");
    detailed.restore();

    const unlabeled = installJsonFetch(() => textResponse("nope", 500));
    restore = unlabeled.restore;
    await expect(fetchAlertStatus()).rejects.toThrow("alerts 500");
  });
});
