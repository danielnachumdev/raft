import { describe, expect, it } from "vitest";
import {
  HTTP_METRICS,
  RESOURCE_METRICS,
  RUNTIME_METRICS,
  formatRuntimeValue,
  runtimePointValue,
  yAxisUnit,
  type RuntimeMetricId,
} from "../../../src/features/trends/runtimeMetrics.ts";

describe("HTTP trend metrics catalog", () => {
  it("keeps resource and HTTP planes distinct", () => {
    expect(RESOURCE_METRICS.every((m) => m.plane === "resources")).toBe(true);
    expect(HTTP_METRICS.every((m) => m.plane === "http")).toBe(true);
    expect(RUNTIME_METRICS.length).toBe(RESOURCE_METRICS.length + HTTP_METRICS.length);
  });

  it("reads HTTP point fields", () => {
    const point = {
      t: "2026-10-09T12:00:00Z",
      rps: 1.5,
      duration_p95_ms: 42,
      status_5xx: 0,
    };
    expect(runtimePointValue(point, "rps")).toBe(1.5);
    expect(runtimePointValue(point, "duration_p95_ms")).toBe(42);
    expect(runtimePointValue(point, "cpu_percent" as RuntimeMetricId)).toBe(null);
    expect(runtimePointValue({ t: "t", rps: "2.5" } as never, "rps")).toBe(2.5);
    expect(runtimePointValue({ t: "t", rps: "nope" } as never, "rps")).toBe(null);
  });

  it("formats duration and rate types", () => {
    expect(formatRuntimeValue(12.34, "duration")).toBe("12.3 ms");
    expect(formatRuntimeValue(2.5, "rate")).toBe("2.50/s");
    expect(yAxisUnit("percent")).toBe("%");
  });
});
