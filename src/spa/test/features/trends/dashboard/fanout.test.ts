import { describe, expect, it } from "vitest";
import {
  defaultPanels,
  graphSubtitle,
  graphTitle,
  graphView,
  headlineStat,
  planesForGraphs,
  seriesPalette,
  type TrendsGraphDraft,
} from "../../../../src/features/trends/dashboard/model/index.ts";
import { metricsFromIds } from "../../../../src/features/trends/panel/metricSelection.ts";
import type { MetricsSeries } from "../../../../src/shared/api/index.ts";
import { metricsAvailable } from "../../../fixtures.ts";

const T1 = "2026-10-15T12:00:00.000Z";
const T2 = "2026-10-15T12:01:00.000Z";

function series(id: string, group: string | null, fields: Record<string, number>[]): MetricsSeries {
  return {
    id,
    label: id,
    kind: id === "host" ? "host" : "container",
    role: id === "host" ? "host" : "app",
    group,
    points: fields.map((f, i) => ({ t: i === 0 ? T1 : T2, ...f })),
  };
}

const data = {
  series: [
    series("demo-api", "shop", [{ cpu_percent: 10, rps: 2 }, { cpu_percent: 30, rps: 4 }]),
    series("demo-web", "shop", [{ cpu_percent: 20, rps: 1 }, { cpu_percent: 50, rps: 3 }]),
    series("host", null, [{ cpu_percent: 5 }]),
  ],
  available: [
    metricsAvailable("demo-web", "shop"),
    metricsAvailable("demo-api", "shop"),
    metricsAvailable("host", null, "host"),
  ],
};

const graph = (over: Partial<TrendsGraphDraft>): TrendsGraphDraft => ({
  title: "",
  metricIds: ["cpu_percent"],
  viewMode: "per_service",
  selected: null,
  size: "half",
  ...over,
});

describe("shared fetch fan-out", () => {
  it("needs both planes for the default layout (one request each)", () => {
    expect(planesForGraphs(defaultPanels())).toEqual(["resources", "http"]);
  });

  it("asks only for planes in use, resources when nothing is plotted", () => {
    expect(planesForGraphs([graph({ metricIds: ["rps"] })])).toEqual(["http"]);
    expect(planesForGraphs([])).toEqual(["resources"]);
    expect(planesForGraphs([graph({ metricIds: [] })])).toEqual(["resources"]);
  });

  it("filters one shared payload differently per graph", () => {
    const cpu = graphView(graph({}), data);
    const rps = graphView(graph({ metricIds: ["rps"] }), data);
    const one = graphView(graph({ selected: ["demo-web"] }), data);
    expect(cpu.visible.map((s) => s.id).sort()).toEqual(["demo-api", "demo-web", "host"]);
    expect(rps.visible.map((s) => s.id).sort()).toEqual(["demo-api", "demo-web"]);
    expect(one.visible.map((s) => s.id)).toEqual(["demo-web"]);
  });

  it("builds group series for group views", () => {
    const got = graphView(graph({ viewMode: "avg_group" }), data);
    expect(got.pickerIds).toEqual(["shop"]);
    expect(got.visible.map((s) => s.id)).toEqual(["group:shop"]);
  });

  it("gives each service the same color slot on every graph", () => {
    const palette = seriesPalette(data.available);
    expect(palette.get("demo-api")).toBe(0);
    expect(palette.get("demo-web")).toBe(1);
    expect(palette.get("group:shop")).toBe(0);
  });
});

describe("graph header copy", () => {
  it("derives a title from metric labels when blank", () => {
    expect(graphTitle(graph({ title: "  CPU " }))).toBe("CPU");
    expect(graphTitle(graph({ metricIds: ["network_rx_bytes", "network_tx_bytes"] }))).toBe("Network RX · Network TX");
    expect(graphTitle(graph({ metricIds: [] }))).toBe("Untitled graph");
  });

  it("summarises view mode and selection", () => {
    expect(graphSubtitle(graph({}), 3, 3, false)).toBe("Per service · all services");
    expect(graphSubtitle(graph({ viewMode: "per_group", selected: ["shop"] }), 1, 2, true)).toBe("Per group · 1 of 2 groups");
  });
});

describe("headlineStat", () => {
  const visible = data.series.slice(0, 2);
  const rps = metricsFromIds(["rps"]);
  it("shows the worst series for percent metrics", () => {
    const got = headlineStat(visible, metricsFromIds(["cpu_percent"]), false)!;
    expect(got.value).toBe(50);
    expect(got.how).toBe("max");
  });

  it("sums additive metrics and averages avg views", () => {
    expect(headlineStat(visible, rps, false)!.value).toBe(7);
    expect(headlineStat(visible, rps, true)!.how).toBe("avg");
    expect(headlineStat(visible, rps, true)!.value).toBe(3.5);
  });

  it("folds same-type metric pairs, uses the first of mixed types", () => {
    const errors = [
      series("demo-api", null, [{ status_4xx: 3, status_5xx: 2 }]),
      series("demo-web", null, [{ status_4xx: 1, status_5xx: 0 }]),
    ];
    const pair = metricsFromIds(["status_4xx", "status_5xx"]);
    expect(headlineStat(errors, pair, false)!.value).toBe(6);
    const mixed = metricsFromIds(["cpu_percent", "rps"]);
    expect(headlineStat(visible, mixed, false)!.metrics).toEqual([mixed[0]]);
  });

  it("does not double-count the HTTP edge total", () => {
    const edge = { ...series("edge", "raft", [{ rps: 7 }]), role: "edge", kind: "http" };
    expect(headlineStat([...visible, edge], rps, false)!.value).toBe(7);
    expect(headlineStat([edge], rps, false)!.value).toBe(7);
  });

  it("returns null without samples or metrics", () => {
    expect(headlineStat([], rps, false)).toBe(null);
    expect(headlineStat(visible, [], false)).toBe(null);
  });
});
