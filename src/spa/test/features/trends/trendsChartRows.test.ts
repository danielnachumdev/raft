import { describe, expect, it } from "vitest";
import type { MetricsSeries } from "../../../src/shared/api/index.ts";
import { RUNTIME_METRICS } from "../../../src/features/trends/runtimeMetrics.ts";
import {
  aggregatePlots,
  axisForType,
  buildAggregateRows,
  buildPerServiceRows,
  LEFT_AXIS,
  needsSplitAxes,
  RIGHT_AXIS,
  toPlotSeries,
  typeIdsForMetrics,
} from "../../../src/features/trends/chart/trendsChartRows.ts";

function series(
  id: string,
  cpu: number,
  mem: number,
  kind: MetricsSeries["kind"] = "container",
): MetricsSeries {
  return {
    id,
    label: id,
    kind,
    role: "app",
    group: null,
    points: [
      {
        t: "2024-01-01T00:00:00Z",
        cpu_percent: cpu,
        memory_used_percent: mem,
        memory_used_bytes: null,
        status_2xx: 10,
        status_5xx: 1,
        duration_p95_ms: 40,
      },
    ],
  };
}

const cpu = RUNTIME_METRICS.find((m) => m.id === "cpu_percent")!;
const mem = RUNTIME_METRICS.find((m) => m.id === "memory_used_percent")!;
const s2xx = RUNTIME_METRICS.find((m) => m.id === "status_2xx")!;
const s5xx = RUNTIME_METRICS.find((m) => m.id === "status_5xx")!;
const p95 = RUNTIME_METRICS.find((m) => m.id === "duration_p95_ms")!;

describe("toPlotSeries", () => {
  it("emits one plot per service when a single metric is selected", () => {
    const plots = toPlotSeries([series("a", 1, 2), series("b", 3, 4)], [cpu]);
    expect(plots.length).toBe(2);
    expect(plots[0].label).toBe("a");
    expect(plots[0].metricId).toBe("cpu_percent");
    expect(plots[0].typeId).toBe("percent");
  });

  it("labels service · metric when multiple metrics are selected", () => {
    const plots = toPlotSeries([series("a", 1, 2)], [cpu, mem]);
    expect(plots.length).toBe(2);
    expect(plots[0].label).toBe("a · CPU %");
    expect(plots[1].label).toBe("a · Memory used %");
    expect(plots[0].axis).toBe(LEFT_AXIS);
    expect(plots[1].axis).toBe(LEFT_AXIS);
  });

  it("shares one axis for same-type multi-select (counts)", () => {
    const plots = toPlotSeries([series("demo-api", 1, 2)], [s2xx, s5xx]);
    expect(plots.every((p) => p.axis === LEFT_AXIS)).toBe(true);
    expect(needsSplitAxes([series("demo-api", 1, 2)], [s2xx, s5xx])).toBe(false);
  });

  it("assigns dual axes by type registry order, not selection order", () => {
    // count before percent in selection, but percent is first in registry
    const plots = toPlotSeries([series("demo-web", 1, 2)], [s2xx, cpu]);
    const types = typeIdsForMetrics([s2xx, cpu]);
    expect(types).toEqual(["percent", "count"]);
    expect(plots.find((p) => p.metricId === "cpu_percent")?.axis).toBe(LEFT_AXIS);
    expect(plots.find((p) => p.metricId === "status_2xx")?.axis).toBe(RIGHT_AXIS);
  });

  it("maps two types to left and right axes", () => {
    const types = typeIdsForMetrics([cpu, s2xx]);
    expect(types).toEqual(["percent", "count"]);
    expect(axisForType("percent", types)).toBe(LEFT_AXIS);
    expect(axisForType("count", types)).toBe(RIGHT_AXIS);
  });
});

describe("multi-metric rows", () => {
  it("builds per-service rows with a column per metric", () => {
    const sample = [series("web", 10, 40)];
    const plots = toPlotSeries(sample, [cpu, mem]);
    const rows = buildPerServiceRows(sample, plots);
    expect(rows.length).toBe(1);
    expect(rows[0][plots[0].chartKey]).toBe(10);
    expect(rows[0][plots[1].chartKey]).toBe(40);
  });

  it("builds one aggregate line per metric", () => {
    const sample = [series("a", 10, 40), series("b", 30, 60)];
    const plots = aggregatePlots([cpu, mem]);
    const rows = buildAggregateRows(sample, plots);
    expect(rows.length).toBe(1);
    expect(rows[0][plots[0].chartKey]).toBe(20);
    expect(rows[0][plots[1].chartKey]).toBe(50);
  });

  it("keeps duration metrics on one shared axis", () => {
    const avg = RUNTIME_METRICS.find((m) => m.id === "duration_avg_ms")!;
    const plots = toPlotSeries([series("demo-api", 1, 2)], [avg, p95]);
    expect(plots.every((p) => p.typeId === "duration")).toBe(true);
    expect(plots.every((p) => p.axis === LEFT_AXIS)).toBe(true);
  });
});

describe("host with single type", () => {
  it("keeps host on the shared left axis (same type as services)", () => {
    const host = series("host", 5, 5, "host");
    const app = series("demo-api", 1, 2);
    expect(needsSplitAxes([host, app], [cpu])).toBe(false);
    const plots = toPlotSeries([host, app], [cpu]);
    expect(plots.every((p) => p.axis === LEFT_AXIS)).toBe(true);
  });
});
