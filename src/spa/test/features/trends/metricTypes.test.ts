import { describe, expect, it } from "vitest";
import {
  formatMetricTick,
  formatMetricValue,
  METRIC_TYPES,
  metricType,
  uniqueTypeIds,
  yAxisSuffix,
} from "../../../src/features/trends/metricTypes.ts";
import { RUNTIME_METRICS } from "../../../src/features/trends/runtimeMetrics.ts";

describe("METRIC_TYPES registry", () => {
  it("exposes the shipped type ids", () => {
    expect(METRIC_TYPES.map((t) => t.id)).toEqual(["percent", "count", "duration", "bytes", "rate", "uptime"]);
  });

  it("looks up type defs by id", () => {
    expect(metricType("percent").label).toBe("Percent");
    expect(yAxisSuffix("duration")).toBe("ms");
    expect(formatMetricValue(12.34, "duration")).toBe("12.3 ms");
    expect(formatMetricValue(2.5, "rate")).toBe("2.50/s");
  });

  it("keeps byte axis ticks short enough for one line", () => {
    expect(formatMetricTick(0, "bytes")).toBe("0 B");
    expect(formatMetricTick(512, "bytes")).toBe("512 B");
    expect(formatMetricTick(800_000_000, "bytes")).toBe("763 MiB");
    expect(formatMetricTick(1.5 * 1024 ** 3, "bytes")).toBe("1.5 GiB");
    expect(formatMetricTick(2 * 1024 ** 2, "bytes")).toBe("2 MiB");
    expect(formatMetricTick(-2048, "bytes")).toBe("-2 KiB");
    expect(formatMetricValue(800_000_000, "bytes")).toBe("762.9 MiB");
  });

  it("orders uniqueTypeIds by registry, not selection order", () => {
    expect(uniqueTypeIds(["rate", "percent", "count"])).toEqual([
      "percent",
      "count",
      "rate",
    ]);
  });
});

describe("metric → type mapping", () => {
  it("assigns every catalog metric a registered type", () => {
    const known = new Set(METRIC_TYPES.map((t) => t.id));
    for (const m of RUNTIME_METRICS) {
      expect(known.has(m.typeId), `${m.id} has unknown type ${m.typeId}`).toBeTruthy();
    }
  });

  it("maps status codes and pids to count", () => {
    for (const id of [
      "pids",
      "in_flight",
      "status_2xx",
      "status_3xx",
      "status_4xx",
      "status_5xx",
    ]) {
      expect(RUNTIME_METRICS.find((m) => m.id === id)?.typeId, id).toBe("count");
    }
  });

  it("maps latencies to duration and uptime to uptime", () => {
    for (const id of [
      "duration_avg_ms",
      "duration_p50_ms",
      "duration_p95_ms",
      "duration_p99_ms",
    ]) {
      expect(RUNTIME_METRICS.find((m) => m.id === id)?.typeId, id).toBe("duration");
    }
    expect(RUNTIME_METRICS.find((m) => m.id === "uptime_seconds")?.typeId).toBe("uptime");
  });
});
