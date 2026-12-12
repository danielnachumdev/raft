import assert from "node:assert/strict";
import { describe, it } from "node:test";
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
    assert.deepEqual(
      METRIC_TYPES.map((t) => t.id),
      ["percent", "count", "duration", "bytes", "rate", "uptime"],
    );
  });

  it("looks up type defs by id", () => {
    assert.equal(metricType("percent").label, "Percent");
    assert.equal(yAxisSuffix("duration"), "ms");
    assert.equal(formatMetricValue(12.34, "duration"), "12.3 ms");
    assert.equal(formatMetricValue(2.5, "rate"), "2.50/s");
  });

  it("keeps byte axis ticks short enough for one line", () => {
    assert.equal(formatMetricTick(0, "bytes"), "0 B");
    assert.equal(formatMetricTick(512, "bytes"), "512 B");
    assert.equal(formatMetricTick(800_000_000, "bytes"), "763 MiB");
    assert.equal(formatMetricTick(1.5 * 1024 ** 3, "bytes"), "1.5 GiB");
    assert.equal(formatMetricTick(2 * 1024 ** 2, "bytes"), "2 MiB");
    assert.equal(formatMetricTick(-2048, "bytes"), "-2 KiB");
    assert.equal(formatMetricValue(800_000_000, "bytes"), "762.9 MiB");
  });

  it("orders uniqueTypeIds by registry, not selection order", () => {
    assert.deepEqual(uniqueTypeIds(["rate", "percent", "count"]), [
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
      assert.ok(known.has(m.typeId), `${m.id} has unknown type ${m.typeId}`);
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
      assert.equal(
        RUNTIME_METRICS.find((m) => m.id === id)?.typeId,
        "count",
        id,
      );
    }
  });

  it("maps latencies to duration and uptime to uptime", () => {
    for (const id of [
      "duration_avg_ms",
      "duration_p50_ms",
      "duration_p95_ms",
      "duration_p99_ms",
    ]) {
      assert.equal(
        RUNTIME_METRICS.find((m) => m.id === id)?.typeId,
        "duration",
        id,
      );
    }
    assert.equal(
      RUNTIME_METRICS.find((m) => m.id === "uptime_seconds")?.typeId,
      "uptime",
    );
  });
});
