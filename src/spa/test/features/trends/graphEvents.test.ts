import { describe, expect, it } from "vitest";
import type { GraphEvent, MetricsSeries } from "../../../src/shared/api/index.ts";
import { mergeTimedRows } from "../../../src/features/trends/chart/chartTimeScale.ts";
import {
  eventMarkerLabel,
  eventMarkerStroke,
  eventsForSeries,
  isRaftLevelEvent,
  seriesForEventFilter,
} from "../../../src/features/trends/chart/graphEvents.ts";

function series(id: string, group = "demo"): MetricsSeries {
  return {
    id,
    label: id,
    kind: "container",
    role: "app",
    group,
    points: [],
  };
}

describe("isRaftLevelEvent", () => {
  it("treats global and edge services as raft-level", () => {
    expect(isRaftLevelEvent({ kind: "up", ts: "t" })).toBe(true);
    expect(isRaftLevelEvent({ kind: "service_down", ts: "t", service: "raft-gate" })).toBe(true);
    expect(isRaftLevelEvent({ kind: "service_down", ts: "t", service: "raft-dashboard" })).toBe(true);
    expect(isRaftLevelEvent({ kind: "deployment", ts: "t", service: "demo-web" })).toBe(false);
  });
});

describe("eventsForSeries", () => {
  it("keeps matching service events and always keeps raft-level", () => {
    const events: GraphEvent[] = [
      { kind: "deployment", ts: "1", service: "demo-web", label: "Deploy web" },
      { kind: "deployment", ts: "2", service: "other", label: "Deploy other" },
      { kind: "down", ts: "3", label: "Stack down" },
      { kind: "service_down", ts: "4", service: "raft-router", label: "Down router" },
    ];
    const got = eventsForSeries(events, [series("demo-web")]);
    expect(got.map((e) => e.ts)).toEqual(["1", "3", "4"]);
  });
});

describe("eventMarkerStroke / label", () => {
  it("colors kinds distinctly and prefers store labels", () => {
    expect(eventMarkerStroke("deployment")).toBe("#0f6b5c");
    expect(eventMarkerStroke("service_down")).toBe("#8b2e1f");
    expect(eventMarkerStroke("scaling")).toBe("#3d5a6c");
    expect(eventMarkerStroke("service_up")).toBe("#1a6b45");
    expect(eventMarkerStroke("unknown")).toBe("#5c564c");
    expect(eventMarkerLabel({ kind: "deployment", ts: "t", label: " Deploy web " })).toBe("Deploy web");
    expect(eventMarkerLabel({
        kind: "scaling",
        ts: "t",
        metadata: { action: "wake" },
      })).toBe("Wake");
    expect(eventMarkerLabel({ kind: "service_up", ts: "t" })).toBe("Up");
    expect(eventMarkerLabel({ kind: "service_down", ts: "t" })).toBe("Down");
    expect(eventMarkerLabel({ kind: "deployment", ts: "t" })).toBe("Deploy");
    expect(eventMarkerLabel({ kind: "up", ts: "t" })).toBe("Stack up");
    expect(eventMarkerLabel({ kind: "down", ts: "t" })).toBe("Stack down");
    expect(eventMarkerLabel({ kind: "update", ts: "t" })).toBe("Raft update");
    expect(eventMarkerLabel({ kind: "gate_redeploy", ts: "t" })).toBe("Gate redeploy");
    expect(eventMarkerLabel({
        kind: "scaling",
        ts: "t",
        metadata: { action: "idle_stop" },
      })).toBe("Idle stop");
    expect(eventMarkerLabel({ kind: "scaling", ts: "t" })).toBe("Scale");
    expect(eventMarkerLabel({ kind: "custom", ts: "t" })).toBe("custom");
  });
});

describe("series continuity with graph events", () => {
  it("does not insert null metric rows at event timestamps", () => {
    const t0 = Date.parse("2026-10-03T12:00:00.000Z");
    const t1 = t0 + 60_000;
    const eventTs = t0 + 30_000;
    const t0Iso = new Date(t0).toISOString();
    const t1Iso = new Date(t1).toISOString();
    const eventIso = new Date(eventTs).toISOString();
    const rows = mergeTimedRows([
      {
        key: "v0",
        points: [
          { ts: t0, t: t0Iso, value: 10 },
          { ts: t1, t: t1Iso, value: 20 },
        ],
      },
    ]);
    const markers = eventsForSeries(
      [{ kind: "deployment", ts: eventIso, service: "demo-web" }],
      [series("demo-web")],
    );
    expect(markers.length).toBe(1);
    expect(rows.length).toBe(2);
    expect(rows.every((r) => typeof r.v0 === "number")).toBe(true);
    expect(rows.some((r) => Number(r.ts) === eventTs)).toBe(false);
  });
});

describe("seriesForEventFilter", () => {
  it("maps avg-group synthetic series back to member compose ids", () => {
    const all = [
      series("demo-api", "demo"),
      series("demo-web", "demo"),
      series("other-api", "other"),
      {
        id: "host",
        label: "Host",
        kind: "host" as const,
        role: "host",
        group: null,
        points: [],
      },
    ];
    const visible = [
      {
        id: "group:demo",
        label: "demo",
        kind: "group" as const,
        role: "group",
        group: "demo",
        points: [],
      },
    ];
    const filtered = seriesForEventFilter(all, visible);
    expect(filtered.map((s) => s.id).sort()).toEqual(["demo-api", "demo-web"]);
    const events: GraphEvent[] = [
      { kind: "deployment", ts: "1", service: "demo-api", label: "Deploy demo-api" },
      { kind: "scaling", ts: "2", service: "demo-web", label: "Wake demo-web" },
      { kind: "deployment", ts: "3", service: "other-api", label: "Deploy other" },
      { kind: "update", ts: "4", label: "Raft update" },
    ];
    expect(eventsForSeries(events, filtered).map((e) => e.ts)).toEqual(["1", "2", "4"]);
  });
});
