import { describe, expect, it } from "vitest";
import {
  ChartHoverHighlight,
  eventKindHover,
  seriesHover,
} from "../../../src/features/trends/chart/chartHover.ts";
import {
  legendItemLabel,
  legendItemOpacity,
  legendSeriesId,
} from "../../../src/features/trends/chart/legendHover.ts";

describe("legendSeriesId", () => {
  it("reads string dataKey from the legend payload", () => {
    expect(legendSeriesId({ dataKey: "v0", value: "demo-api" })).toBe("v0");
    expect(legendSeriesId({ dataKey: 1 })).toBe(null);
    expect(legendSeriesId({ value: "demo-api" })).toBe(null);
  });
});

describe("legendItemLabel", () => {
  const labels = { v0: "demo-api", v1: "demo-web" };

  it("prefers chartKey labels over the raw legend value", () => {
    expect(legendItemLabel("v0", { dataKey: "v0", value: "v0" }, labels)).toBe("demo-api");
    expect(legendItemLabel("demo-web", { dataKey: "v1", value: "demo-web" }, labels)).toBe("demo-web");
  });
});

describe("legendItemOpacity", () => {
  it("matches ChartHoverHighlight line opacity for the series", () => {
    const hover = new ChartHoverHighlight(seriesHover("v0"));
    expect(legendItemOpacity({ dataKey: "v0" }, hover)).toBe(1);
    expect(legendItemOpacity({ dataKey: "v1" }, hover) < 0.5).toBeTruthy();
  });

  it("dims every series while an event kind is hovered", () => {
    const hover = new ChartHoverHighlight(eventKindHover("deployment"));
    expect(legendItemOpacity({ dataKey: "v0" }, hover) < 0.5).toBeTruthy();
  });

  it("stays fully opaque at rest", () => {
    const hover = new ChartHoverHighlight(null);
    expect(legendItemOpacity({ dataKey: "v0" }, hover)).toBe(1);
  });
});
