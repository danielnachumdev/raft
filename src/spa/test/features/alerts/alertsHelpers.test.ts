import { describe, expect, it } from "vitest";
import {
  addLeaf,
  countLeaves,
  defaultLeaf,
  emptyRuleDraft,
  formatAlertDuration,
  kindsForSource,
  parseAlertDuration,
  routingLabel,
  ruleStateChip,
  severityChip,
  ruleStateFor,
  summarizeCondition,
  validateDraft,
  wrapInGroup,
  type AlertCatalogPayload,
} from "../../../src/features/alerts/alertsHelpers.ts";

const catalog: AlertCatalogPayload = {
  sources: [
    {
      type_id: "metrics.http",
      label: "HTTP",
      value_type: "numeric",
      select_fields: [
        {
          key: "target",
          label: "Target",
          kind: "select",
          options: [{ value: "demo-api", label: "demo-api" }],
          default: "demo-api",
        },
        {
          key: "metric",
          label: "Metric",
          kind: "select",
          options: [{ value: "error_rate_5xx", label: "5xx" }],
          default: "error_rate_5xx",
        },
      ],
      metrics: [],
    },
  ],
  kinds: [
    {
      kind_id: "threshold",
      label: "Threshold",
      value_types: ["numeric"],
      fields: [{ key: "value", label: "Value", kind: "number", default: 0.05 }],
    },
  ],
  severities: ["info", "warning", "error", "critical"],
  noData: ["ok", "alerting", "keep"],
  limits: { maxRules: 200, maxLeaves: 8, maxDepth: 3 },
};

describe("alertsHelpers", () => {
  it("parses and formats durations", () => {
    expect(parseAlertDuration("5m")).toBe(300);
    expect(parseAlertDuration("300")).toBe(300);
    expect(parseAlertDuration("nope")).toBe(null);
    expect(formatAlertDuration(300)).toBe("5m");
    expect(formatAlertDuration(45)).toBe("45s");
  });

  it("builds drafts and validates", () => {
    const draft = emptyRuleDraft(catalog);
    draft.id = "demo-api-5xx-rate";
    draft.name = "demo";
    expect(validateDraft(draft)).toEqual([]);
    draft.id = "BAD";
    expect(validateDraft(draft).length > 0).toBeTruthy();
  });

  it("summarizes and edits trees", () => {
    const leaf = defaultLeaf(catalog);
    expect(summarizeCondition(leaf).includes("metrics.http")).toBeTruthy();
    const group = wrapInGroup(leaf, [], "all");
    expect(countLeaves(group)).toBe(1);
    const grown = addLeaf(group, [], defaultLeaf(catalog));
    expect(countLeaves(grown)).toBe(2);
  });

  it("routing and state helpers", () => {
    expect(routingLabel([], [])).toBe("All enabled channels");
    expect(routingLabel(["ops-primary", "gone"], [{ id: "ops-primary" }])).toBe("ops-primary, gone (missing)");
    expect(ruleStateFor(null, "x", false)).toBe("disabled");
    expect(ruleStateFor({ rules: { x: { state: "firing" } } }, "x", true)).toBe("firing");
    expect(kindsForSource(catalog, "metrics.http").length >= 1).toBeTruthy();
  });
});

describe("chip tones", () => {
  it("maps rule states", () => {
    expect(ruleStateChip("firing")).toBe("chip chip-bad");
    expect(ruleStateChip("pending")).toBe("chip chip-warn");
    expect(ruleStateChip("suppressed")).toBe("chip chip-warn");
    expect(ruleStateChip("ok")).toBe("chip chip-ok");
    expect(ruleStateChip("disabled")).toBe("chip");
  });

  it("maps severities case-insensitively", () => {
    expect(severityChip("Critical")).toBe("chip chip-bad");
    expect(severityChip("error")).toBe("chip chip-bad");
    expect(severityChip("warning")).toBe("chip chip-warn");
    expect(severityChip("info")).toBe("chip chip-idle");
    expect(severityChip("custom")).toBe("chip");
  });
});
