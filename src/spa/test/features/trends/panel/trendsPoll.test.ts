import { describe, expect, it } from "vitest";
import type { MetricsPayload, MetricsSeries } from "../../../../src/shared/api/index.ts";
import {
  applyFull,
  applyPayloadMeta,
  mergePayloads,
  mergeSeries,
  metricsFetcher,
  planesCacheKey,
  toggleId,
} from "../../../../src/features/trends/panel/trendsPoll.ts";
import { fetchHttpMetrics, fetchMetrics } from "../../../../src/shared/api/index.ts";

function series(id: string, points: { t: string; cpu_percent: number }[]): MetricsSeries {
  return {
    id,
    label: id,
    kind: "container",
    role: "app",
    points,
  };
}

describe("trends poll helpers", () => {
  it("selects the plane fetcher and cache key", () => {
    expect(metricsFetcher("http")).toBe(fetchHttpMetrics);
    expect(metricsFetcher("resources")).toBe(fetchMetrics);
    expect(planesCacheKey(["http", "resources"], "win:3600")).toBe(
      "http+resources:win:3600",
    );
    expect(planesCacheKey([], "win:3600")).toBe("resources:win:3600");
  });

  it("applies full payloads and meta setters", () => {
    const payload: MetricsPayload = {
      window_seconds: 900,
      from: "a",
      to: "b",
      cursor: "c1",
      available: [{ id: "demo-api", label: "demo-api", kind: "container", role: "app" }],
      series: [series("demo-api", [{ t: "t1", cpu_percent: 1 }])],
      events: [{ kind: "up", ts: "t1" }],
      bounds: {
        retention_max_age_days: 2,
        retention_max_bytes: 1,
        available_from: "t0",
        earliest_ts: "t0",
        max_window_seconds: 86400,
      },
      clamped: true,
      clamp_message: "clamped",
    };
    let gotSeries: MetricsSeries[] = [];
    applyFull(
      payload,
      (s) => {
        gotSeries = s;
      },
      (a) => expect(a).toHaveLength(1),
      (e) => expect(e).toHaveLength(1),
    );
    expect(gotSeries[0]?.id).toBe("demo-api");
    applyPayloadMeta(
      payload,
      (b) => expect(b?.max_window_seconds).toBe(86400),
      (m) => expect(m).toBe("clamped"),
      (t) => expect(t).toBe("b"),
      (n) => expect(n).toBe(900),
    );
  });

  it("merges series points by timestamp", () => {
    const prev = [series("demo-api", [{ t: "t1", cpu_percent: 1 }])];
    const delta = [
      series("demo-api", [
        { t: "t1", cpu_percent: 9 },
        { t: "t2", cpu_percent: 3 },
      ]),
      series("demo-web", [{ t: "t1", cpu_percent: 4 }]),
    ];
    const merged = mergeSeries(prev, delta);
    expect(merged.find((s) => s.id === "demo-api")?.points).toEqual([
      { t: "t1", cpu_percent: 9 },
      { t: "t2", cpu_percent: 3 },
    ]);
    expect(merged.some((s) => s.id === "demo-web")).toBe(true);
  });

  it("merges multi-plane payloads and toggles ids in catalog order", () => {
    const a: MetricsPayload = {
      window_seconds: 60,
      from: "a",
      to: "b",
      cursor: null,
      available: [{ id: "demo-api", label: "a", kind: "container", role: "app" }],
      series: [series("demo-api", [{ t: "t1", cpu_percent: 1 }])],
      clamped: false,
    };
    const b: MetricsPayload = {
      ...a,
      available: [{ id: "edge", label: "edge", kind: "edge", role: "edge" }],
      series: [series("edge", [{ t: "t1", cpu_percent: 2 }])],
      events: [{ kind: "up", ts: "t1" }],
      clamped: true,
      clamp_message: "old",
    };
    expect(mergePayloads([]).series).toEqual([]);
    expect(mergePayloads([a])).toBe(a);
    const merged = mergePayloads([a, b]);
    expect(merged.series.map((s) => s.id).sort()).toEqual(["demo-api", "edge"]);
    expect(merged.clamped).toBe(true);
    expect(merged.clamp_message).toBe("old");
    expect(toggleId(["a"], "b", ["a", "b", "c"])).toEqual(["a", "b"]);
    expect(toggleId(["a", "b"], "a", ["a", "b"])).toEqual(["b"]);
  });
});


