import { describe, expect, it } from "vitest";
import {
  clipRowsStable,
  formatTickTime,
  formatTooltipTime,
  liveNowIntervalMs,
  LIVE_TICK_MAX_MS,
  LIVE_TICK_MIN_MS,
  mergeTimedRows,
  type TimedValue,
} from "../../../src/features/trends/chart/chartTimeScale.ts";

const T0 = Date.parse("2026-10-03T18:00:00.000Z");

function pts(count: number, stepMs = 60_000): TimedValue[] {
  return Array.from({ length: count }, (_, i) => {
    const ts = T0 + i * stepMs;
    return { ts, t: new Date(ts).toISOString(), value: i };
  });
}

describe("mergeTimedRows row shape", () => {
  it("carries only ts, t and series keys (no per-row formatted label)", () => {
    const rows = mergeTimedRows([
      { key: "a", points: pts(3) },
      { key: "b", points: pts(3) },
    ]);
    for (const row of rows) {
      expect(Object.keys(row).sort()).toEqual(["a", "b", "t", "ts"]);
    }
  });
});

describe("clipRowsStable", () => {
  const rows = pts(10).map(({ ts, t, value }) => ({ ts, t, v: value }));
  const domain = (startIdx: number, endIdx: number) => ({
    startMs: T0 + startIdx * 60_000,
    endMs: T0 + endIdx * 60_000,
  });

  it("returns a fresh slice without a previous array", () => {
    const out = clipRowsStable(rows, domain(2, 5), null);
    expect(out.map((r) => r.v)).toEqual([2, 3, 4, 5]);
  });

  it("keeps the previous identity while the visible slice is unchanged", () => {
    const prev = clipRowsStable(rows, domain(2, 5), null);
    const crawled = { startMs: domain(2, 5).startMs - 30_000, endMs: domain(2, 5).endMs + 30_000 };
    expect(clipRowsStable(rows, crawled, prev)).toBe(prev);
  });

  it("returns a new array once a sample scrolls in or out", () => {
    const prev = clipRowsStable(rows, domain(2, 5), null);
    const next = clipRowsStable(rows, domain(3, 6), prev);
    expect(next).not.toBe(prev);
    expect(next.map((r) => r.v)).toEqual([3, 4, 5, 6]);
  });

  it("returns a new array when the source rows were rebuilt", () => {
    const prev = clipRowsStable(rows, domain(2, 5), null);
    const rebuilt = rows.map((r) => ({ ...r }));
    expect(clipRowsStable(rebuilt, domain(2, 5), prev)).not.toBe(prev);
  });

  it("treats two empty slices as unchanged", () => {
    const prev = clipRowsStable(rows, domain(20, 30), null);
    expect(clipRowsStable(rows, domain(21, 31), prev)).toBe(prev);
  });
});

describe("liveNowIntervalMs", () => {
  it("scales with the window (~600 ticks per window)", () => {
    expect(liveNowIntervalMs(3600)).toBe(6000);
    expect(liveNowIntervalMs(900)).toBe(1500);
  });

  it("clamps to [1s, 15s]", () => {
    expect(liveNowIntervalMs(60)).toBe(LIVE_TICK_MIN_MS);
    expect(liveNowIntervalMs(0)).toBe(LIVE_TICK_MIN_MS);
    expect(liveNowIntervalMs(21_600)).toBe(LIVE_TICK_MAX_MS);
    expect(liveNowIntervalMs(604_800)).toBe(LIVE_TICK_MAX_MS);
  });
});

describe("chart time formatting parity", () => {
  const samples = [T0, T0 + 13 * 3_600_000 + 7 * 60_000, Date.parse("2026-01-31T23:59:59Z")];

  it("formatTickTime matches toLocaleTimeString / toLocaleDateString", () => {
    for (const ms of samples) {
      const d = new Date(ms);
      expect(formatTickTime(ms)).toBe(d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
      expect(formatTickTime(ms, 7 * 86_400_000)).toBe(d.toLocaleDateString([], { month: "short", day: "numeric" }));
    }
    expect(formatTickTime(Number.NaN)).toBe("NaN");
  });

  it("formatTooltipTime matches toLocaleString", () => {
    for (const ms of samples) {
      const iso = new Date(ms).toISOString();
      expect(formatTooltipTime(iso)).toBe(new Date(iso).toLocaleString());
    }
    expect(formatTooltipTime("not-a-date")).toBe("not-a-date");
  });
});
