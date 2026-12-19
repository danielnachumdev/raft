import { describe, expect, it } from "vitest";
import {
  applyAbsoluteTimes,
  applyCustomDuration,
  clampWindowSec,
  customSeconds,
  defaultRangeState,
  isLiveQuery,
  isRollingWindow,
  metricsCacheKey,
  parseRange,
  presetSelectValue,
  selectRangeKind,
  toQuery,
} from "../../../../src/features/trends/range/index.ts";
import {
  availableFromMs,
  maxWindowSec,
  tooOldMessage,
} from "../../../../src/features/trends/range/clamp.ts";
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

describe("range bounds and absolute mode", () => {
  it("falls back when bounds are missing or too small", () => {
    expect(maxWindowSec(null)).toBe(30 * 86400);
    expect(maxWindowSec({ ...bounds, max_window_seconds: 10 })).toBe(30 * 86400);
    expect(clampWindowSec(0, bounds).windowSec).toBe(3600);
    expect(clampWindowSec(10, bounds).windowSec).toBe(60);
    expect(availableFromMs(null, Date.parse("2026-10-06T12:00:00.000Z"))).toBe(
      Date.parse("2026-10-06T12:00:00.000Z") - 30 * 86400 * 1000,
    );
    expect(
      availableFromMs(
        { ...bounds, available_from: "not-a-date" },
        Date.parse("2026-10-06T12:00:00.000Z"),
      ),
    ).toBe(Date.parse("2026-10-06T12:00:00.000Z") - bounds.max_window_seconds * 1000);
    expect(tooOldMessage(null)).toMatch(/30 days/);
  });

  it("enters absolute mode and clamps inverted times", () => {
    const now = Date.parse("2026-10-05T12:00:00.000Z");
    const absolute = selectRangeKind(defaultRangeState(), "absolute", bounds, now);
    expect(absolute.mode).toBe("absolute");
    const clamped = applyAbsoluteTimes(
      absolute,
      "2026-10-05T13:00",
      "2026-10-05T11:00",
      bounds,
      now,
    );
    expect(clamped.mode).toBe("absolute");
    expect(clamped.windowSec).toBeGreaterThanOrEqual(60);
  });

  it("parses stored range payloads and rejects junk", () => {
    expect(parseRange(defaultRangeState())).toEqual(defaultRangeState());
    expect(parseRange(null)).toBe(null);
    expect(parseRange({ mode: "nope" })).toBe(null);
    expect(parseRange({ ...defaultRangeState(), windowSec: Number.NaN })).toBe(
      null,
    );
  });

  it("treats unmatched preset windows as custom in the select value", () => {
    expect(presetSelectValue(defaultRangeState())).toBe("3600");
    expect(
      presetSelectValue({ ...defaultRangeState(), windowSec: 1234 }),
    ).toBe("custom");
    expect(
      presetSelectValue({ ...defaultRangeState(), mode: "absolute" }),
    ).toBe("absolute");
  });
});

