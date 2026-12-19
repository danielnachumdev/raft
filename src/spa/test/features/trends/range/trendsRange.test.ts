import { describe, expect, it } from "vitest";
import {
  applyCustomDuration,
  clampWindowSec,
  customSeconds,
  defaultRangeState,
  isLiveQuery,
  isRollingWindow,
  metricsCacheKey,
  selectRangeKind,
  toQuery,
} from "../../../../src/features/trends/range/index.ts";
import { metricsBounds } from "../../../fixtures.ts";

const bounds = metricsBounds();

describe("customSeconds", () => {
  it("converts units to seconds", () => {
    expect(customSeconds(15, "minutes")).toBe(900);
    expect(customSeconds(2, "hours")).toBe(7200);
    expect(customSeconds(1, "days")).toBe(86400);
  });
});

describe("clampWindowSec", () => {
  it("caps lookback at retention max window", () => {
    const got = clampWindowSec(86400 * 10, bounds);
    expect(got.windowSec).toBe(2 * 86400);
    expect(got.message && got.message.includes("2 days")).toBeTruthy();
  });
});

describe("toQuery / cache / live", () => {
  it("preset sends window only", () => {
    const q = toQuery(defaultRangeState());
    expect(q).toEqual({ window: 3600 });
    expect(metricsCacheKey(q)).toBe("win:3600");
    expect(isLiveQuery(q)).toBe(true);
    expect(isRollingWindow(q)).toBe(true);
  });

  it("custom duration is rolling (not pinned)", () => {
    const q = toQuery({
      ...defaultRangeState(),
      mode: "custom",
      windowSec: 7200,
    });
    expect(q).toEqual({ window: 7200 });
    expect(isRollingWindow(q)).toBe(true);
  });

  it("absolute query is not live when end is in the past", () => {
    const q = {
      window: 3600,
      start: "2026-10-05T10:00:00.000Z",
      end: "2026-10-05T11:00:00.000Z",
    };
    expect(isLiveQuery(q, Date.parse("2026-10-06T12:00:00.000Z"))).toBe(false);
    expect(isRollingWindow(q)).toBe(false);
    expect(metricsCacheKey(q)).toBe("abs:2026-10-05T10:00:00.000Z:2026-10-05T11:00:00.000Z");
  });
});

describe("selectRangeKind", () => {
  it("keeps presets and enters custom", () => {
    const preset = selectRangeKind(defaultRangeState(), "900", bounds);
    expect(preset.mode).toBe("preset");
    expect(preset.windowSec).toBe(900);
    expect(selectRangeKind(preset, "custom", bounds).mode).toBe("custom");
  });
});

describe("applyCustomDuration", () => {
  it("clamps custom days to retention", () => {
    const got = applyCustomDuration(defaultRangeState(), 10, "days", bounds);
    expect(got.windowSec).toBe(2 * 86400);
  });
});
