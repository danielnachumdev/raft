import { describe, expect, it } from "vitest";
import type { GraphEvent } from "../../../src/shared/api/index.ts";
import {
  ChartHoverHighlight,
  eventKindHover,
  seriesHover,
} from "../../../src/features/trends/chart/chartHover.ts";

describe("ChartHoverHighlight series grouping", () => {
  it("emphasizes every id in the hovered series group, not other series", () => {
    const hover = new ChartHoverHighlight(seriesHover("svc-a"));
    const ids = ["svc-a", "svc-b", "svc-a"];
    expect(hover.emphasizedSeriesIds(ids)).toEqual(["svc-a", "svc-a"]);
    expect(hover.seriesTone("svc-a")).toBe("active");
    expect(hover.seriesTone("svc-b")).toBe("dim");
    expect(hover.lineOpacity("svc-a")).toBe(1);
    expect(hover.lineOpacity("svc-b") < 0.5).toBeTruthy();
    expect(hover.lineStrokeWidth("svc-a") > hover.lineStrokeWidth("svc-b")).toBeTruthy();
  });

  it("dims series while an event kind is hovered", () => {
    const hover = new ChartHoverHighlight(eventKindHover("deployment"));
    expect(hover.seriesTone("svc-a")).toBe("dim");
    expect(hover.emphasizedSeriesIds(["svc-a", "svc-b"])).toEqual([]);
  });
});

describe("ChartHoverHighlight event-kind grouping", () => {
  it("emphasizes every event of the hovered kind across timestamps", () => {
    const events: GraphEvent[] = [
      { kind: "deployment", ts: "t1", service: "web" },
      { kind: "service_down", ts: "t2", service: "web" },
      { kind: "deployment", ts: "t3", service: "api" },
    ];
    const hover = new ChartHoverHighlight(eventKindHover("deployment"));
    const kinds = events.map((e) => e.kind);
    expect(hover.emphasizedEventKinds(kinds)).toEqual(["deployment"]);
    expect(hover.eventTone("deployment")).toBe("active");
    expect(hover.eventTone("service_down")).toBe("dim");
    expect(hover.eventStrokeWidth("deployment") > hover.eventStrokeWidth("service_down")).toBeTruthy();
    expect(hover.eventOpacity("deployment") > hover.eventOpacity("service_down")).toBeTruthy();
  });

  it("dims events while a series is hovered", () => {
    const hover = new ChartHoverHighlight(seriesHover("svc-a"));
    expect(hover.eventTone("deployment")).toBe("dim");
    expect(hover.emphasizedEventKinds(["deployment", "service_down"])).toEqual([]);
  });
});

describe("ChartHoverHighlight rest state", () => {
  it("treats all marks equally when nothing is hovered", () => {
    const hover = new ChartHoverHighlight(null);
    expect(hover.seriesTone("svc-a")).toBe("rest");
    expect(hover.eventTone("deployment")).toBe("rest");
    expect(hover.emphasizedSeriesIds(["a", "b"])).toEqual([]);
    expect(hover.emphasizedEventKinds(["deployment"])).toEqual([]);
    expect(hover.lineStrokeWidth("a")).toBe(hover.lineStrokeWidth("b"));
  });
});
