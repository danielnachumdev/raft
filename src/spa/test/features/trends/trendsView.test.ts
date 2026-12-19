import { describe, expect, it } from "vitest";
import {
  buildPerGroupSeries,
  isSingleLineAvg,
  resolveVisibleSeries,
  seriesInGroups,
  UNGROUPED_ID,
} from "../../../src/features/trends/panel/trendsView.ts";
import { metricsSeries } from "../../fixtures.ts";

const sample = [
  metricsSeries("host", null, [{ t: "t1", cpu: 90 }]),
  metricsSeries("demo-web", "demo", [
    { t: "t1", cpu: 10, mem: 40 },
    { t: "t2", cpu: 20, mem: 50 },
  ]),
  metricsSeries("demo-api", "demo", [
    { t: "t1", cpu: 30, mem: 60 },
    { t: "t2", cpu: 40, mem: 70 },
  ]),
  metricsSeries("solo", null, [{ t: "t1", cpu: 50 }]),
];

describe("isSingleLineAvg", () => {
  it("is true only for avg_all", () => {
    expect(isSingleLineAvg("avg_all")).toBe(true);
    expect(isSingleLineAvg("avg_group")).toBe(false);
    expect(isSingleLineAvg("per_group")).toBe(false);
    expect(isSingleLineAvg("per_service")).toBe(false);
  });
});

describe("buildPerGroupSeries", () => {
  it("emits one mean series per selected group with all metric fields", () => {
    const got = buildPerGroupSeries(sample, ["demo", UNGROUPED_ID]);
    expect(got.map((s) => s.id)).toEqual(["group:demo", `group:${UNGROUPED_ID}`]);
    const demo = got[0];
    expect(demo.label).toBe("demo");
    expect(demo.kind).toBe("group");
    expect(demo.points[0].cpu_percent).toBe(20);
    expect(demo.points[0].memory_used_percent).toBe(50);
    expect(demo.points[1].cpu_percent).toBe(30);
    expect(demo.points[1].memory_used_percent).toBe(60);
    expect(got[1].points[0].cpu_percent).toBe(50);
  });
});

describe("resolveVisibleSeries", () => {
  it("avg_group plots one averaged line per group (not a global avg)", () => {
    const got = resolveVisibleSeries({
      series: sample,
      viewMode: "avg_group",
      selected: null,
      activeIds: ["demo", UNGROUPED_ID],
    });
    expect(got.length).toBe(2);
    expect(got.map((s) => s.id)).toEqual(["group:demo", `group:${UNGROUPED_ID}`]);
    expect(got[0].points[0].cpu_percent).toBe(20);
  });

  it("avg_group respects the group sidebar selection", () => {
    const got = resolveVisibleSeries({
      series: sample,
      viewMode: "avg_group",
      selected: ["demo"],
      activeIds: ["demo"],
    });
    expect(got.length).toBe(1);
    expect(got[0].id).toBe("group:demo");
  });

  it("per_service filters by selected service ids", () => {
    const got = resolveVisibleSeries({
      series: sample,
      viewMode: "per_service",
      selected: ["demo-web"],
      activeIds: ["demo-web"],
    });
    expect(got.map((s) => s.id)).toEqual(["demo-web"]);
  });
});

describe("seriesInGroups", () => {
  it("returns member services only", () => {
    const got = seriesInGroups(sample, ["demo"]);
    expect(got.map((s) => s.id)).toEqual(["demo-web", "demo-api"]);
  });
});
