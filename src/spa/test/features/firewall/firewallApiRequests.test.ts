import { afterEach, describe, expect, it } from "vitest";
import { appResourceCache } from "../../../src/shared/cache/index.ts";
import {
  applyInspectionFirewallRule,
  dismissFirewallRecommendation,
  exportFirewall,
  fetchInspectionFirewallDraft,
  importFirewall,
  removeInspectionFirewallRule,
  type FirewallRule,
} from "../../../src/features/firewall/firewallApi.ts";
import {
  installJsonFetch,
  jsonResponse,
  textResponse,
} from "../../helpers/jsonFetch.ts";

const rule: FirewallRule = {
  id: "r1",
  cidr: "203.0.113.0/24",
  port: 443,
  protocol: "tcp",
  service: "demo-api",
  action: "deny",
};

const document = { version: 1, rules: [rule] };

let restore: (() => void) | undefined;

afterEach(() => {
  restore?.();
  restore = undefined;
  appResourceCache.clear();
});

describe("firewall import/export and inspection APIs", () => {
  it("exports, imports, drafts, applies, dismisses, and removes", async () => {
    const mock = installJsonFetch((url, init) => {
      const method = (init?.method ?? "GET").toUpperCase();
      if (url === "/api/firewall/export") return jsonResponse(document);
      if (url === "/api/firewall/import" && method === "POST") {
        return jsonResponse(document);
      }
      if (url.startsWith("/api/firewall/from-inspection?")) {
        expect(url).toContain("client_ip=203.0.113.10");
        expect(url).toContain("service=demo-api");
        expect(url).toContain("action=deny");
        return jsonResponse({
          cidr: rule.cidr,
          rule,
          matches: [],
          insert: "prepend",
        });
      }
      if (url === "/api/firewall/from-inspection" && method === "POST") {
        return jsonResponse(document);
      }
      if (url === "/api/firewall/from-inspection/remove" && method === "POST") {
        return jsonResponse({ version: 1, rules: [] });
      }
      if (url.endsWith("/dismiss") && method === "POST") {
        return jsonResponse({ recommendations: [] });
      }
      throw new Error(`${url} ${method}`);
    });
    restore = mock.restore;
    expect(await exportFirewall()).toEqual(document);
    expect(await importFirewall({ version: 1, rules: [rule] })).toEqual(document);
    expect(
      (
        await fetchInspectionFirewallDraft({
          clientIp: "203.0.113.10",
          service: "demo-api",
          action: "deny",
        })
      ).rule.id,
    ).toBe("r1");
    expect(await applyInspectionFirewallRule(rule)).toEqual(document);
    expect(await removeInspectionFirewallRule({ clientIp: "203.0.113.10" })).toEqual({
      version: 1,
      rules: [],
    });
    expect(await dismissFirewallRecommendation("rec-1")).toEqual([]);
  });

  it("throws detail or a labeled status", async () => {
    const detailed = installJsonFetch(() =>
      jsonResponse({ detail: "firewall locked" }, 403),
    );
    restore = detailed.restore;
    await expect(exportFirewall()).rejects.toThrow("firewall locked");
    detailed.restore();
    const unlabeled = installJsonFetch(() => textResponse("x", 500));
    restore = unlabeled.restore;
    await expect(exportFirewall()).rejects.toThrow("export firewall 500");
  });
});
