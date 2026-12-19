import { describe, expect, it } from "vitest";
import {
  DEFAULT_METRIC_IDS,
  isMetricTypeBlocked,
  MAX_METRIC_TYPES,
  metricFilterSections,
  metricsFromIds,
  planesForMetrics,
  selectedTypeIds,
  toggleMetricId,
} from "../../../src/features/trends/panel/metricSelection.ts";

describe("DEFAULT_METRIC_IDS", () => {
  it("defaults to CPU percent only", () => {
    expect(DEFAULT_METRIC_IDS).toEqual(["cpu_percent"]);
  });
});

describe("toggleMetricId", () => {
  it("adds and removes while preserving catalog order", () => {
    const withMem = toggleMetricId(["cpu_percent"], "memory_used_percent");
    expect(withMem).toEqual(["cpu_percent", "memory_used_percent"]);
    expect(toggleMetricId(withMem, "cpu_percent")).toEqual([
      "memory_used_percent",
    ]);
  });

  it("can clear down to empty", () => {
    expect(toggleMetricId(["cpu_percent"], "cpu_percent")).toEqual([]);
  });

  it("refuses a third type while allowing same-type siblings", () => {
    const twoTypes = toggleMetricId(["cpu_percent"], "status_2xx");
    expect(selectedTypeIds(twoTypes)).toEqual(["percent", "count"]);
    expect(MAX_METRIC_TYPES).toBe(2);
    expect(isMetricTypeBlocked(twoTypes, "network_rx_bytes")).toBe(true);
    expect(toggleMetricId(twoTypes, "network_rx_bytes")).toEqual(twoTypes);
    expect(isMetricTypeBlocked(twoTypes, "status_5xx")).toBe(false);
    expect(toggleMetricId(twoTypes, "status_5xx")).toEqual([
      "cpu_percent",
      "status_2xx",
      "status_5xx",
    ]);
    expect(isMetricTypeBlocked(twoTypes, "memory_used_percent")).toBe(false);
  });

  it("unchecking frees a type slot for a new type", () => {
    const two = ["cpu_percent", "status_2xx"] as const;
    expect(isMetricTypeBlocked([...two], "duration_p95_ms")).toBe(true);
    const onlyCount = toggleMetricId([...two], "cpu_percent");
    expect(onlyCount).toEqual(["status_2xx"]);
    expect(isMetricTypeBlocked(onlyCount, "duration_p95_ms")).toBe(false);
    expect(toggleMetricId(onlyCount, "duration_p95_ms")).toEqual([
      "duration_p95_ms",
      "status_2xx",
    ]);
  });
});

describe("planesForMetrics", () => {
  it("lists unique planes for selected metrics", () => {
    const metrics = metricsFromIds(["cpu_percent", "rps", "memory_used_percent"]);
    expect(planesForMetrics(metrics)).toEqual(["resources", "http"]);
  });

  it("is empty when nothing selected", () => {
    expect(planesForMetrics([])).toEqual([]);
  });
});

describe("metricFilterSections", () => {
  it("groups Resources then HTTP with type headings inside", () => {
    const sections = metricFilterSections();
    expect(sections.map((s) => s.plane)).toEqual(["resources", "http"]);
    const resourceTypes = sections[0].types.map((t) => t.type.id);
    expect(resourceTypes.includes("percent")).toBeTruthy();
    expect(resourceTypes.includes("bytes")).toBeTruthy();
    expect(resourceTypes.includes("count")).toBeTruthy();
    expect(resourceTypes.includes("uptime")).toBeTruthy();
    const httpTypes = sections[1].types.map((t) => t.type.id);
    expect(httpTypes).toEqual(["count", "duration", "rate"]);
  });
});
