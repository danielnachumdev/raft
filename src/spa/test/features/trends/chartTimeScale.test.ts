import { describe, expect, it } from "vitest";
import {
  bridgeMissingSeriesValues,
  clipRowsToDomain,
  DEFAULT_SAMPLE_INTERVAL_MS,
  GAP_INTERVAL_MULTIPLIER,
  chartEndMs,
  inferGapMs,
  mergeTimedRows,
  tickStepMs,
  timeAxisTicks,
  toEpochMs,
  windowDomain,
  withGapBreaks,
  type TimedValue,
} from "../../../src/features/trends/chart/chartTimeScale.ts";
import { isIsolatedSeriesPoint } from "../../../src/features/trends/chart/isolatedSeriesPoint.ts";

describe("toEpochMs", () => {
  it("parses ISO timestamps", () => {
    const ms = toEpochMs("2026-10-03T18:24:00.000Z");
    expect(ms).toBe(Date.parse("2026-10-03T18:24:00.000Z"));
  });

  it("returns null for invalid input", () => {
    expect(toEpochMs("not-a-date")).toBe(null);
  });
});

describe("windowDomain", () => {
  it("spans windowSeconds ending at endMs", () => {
    const end = Date.parse("2026-10-03T19:00:00.000Z");
    const domain = windowDomain(900, end);
    expect(domain.endMs).toBe(end);
    expect(domain.startMs).toBe(end - 900_000);
  });
});

describe("chartEndMs", () => {
  it("follows now for rolling lookback", () => {
    const now = Date.parse("2026-10-06T12:00:00.000Z");
    expect(chartEndMs({
        rolling: true,
        nowMs: now,
        rangeEndIso: "2026-10-06T11:00:00.000Z",
      })).toBe(now);
  });

  it("pins point-in-time to payload end", () => {
    const iso = "2026-10-05T11:00:00.000Z";
    expect(chartEndMs({
        rolling: false,
        nowMs: Date.parse("2026-10-06T12:00:00.000Z"),
        rangeEndIso: iso,
      })).toBe(Date.parse(iso));
  });
});

describe("clipRowsToDomain", () => {
  it("drops samples outside the window", () => {
    const end = Date.parse("2026-10-03T19:00:00.000Z");
    const domain = windowDomain(60, end);
    const rows = clipRowsToDomain(
      [
        { ts: domain.startMs - 1, v: 1 },
        { ts: domain.startMs, v: 2 },
        { ts: domain.endMs, v: 3 },
        { ts: domain.endMs + 1, v: 4 },
      ],
      domain,
    );
    expect(rows.map((r) => r.v)).toEqual([2, 3]);
  });
});

describe("inferGapMs", () => {
  it("uses 2× median spacing so downsampled cadence still connects", () => {
    const t0 = Date.parse("2026-10-03T18:00:00.000Z");
    // ≥3 gaps so median 180s is trusted as cadence.
    const points: TimedValue[] = [0, 1, 2, 3].map((i) => ({
      ts: t0 + i * 180_000,
      t: `t${i}`,
      value: i,
    }));
    expect(inferGapMs(points)).toBe(360_000);
  });

  it("caps short-series cadence so a lone jump still breaks", () => {
    const t0 = Date.parse("2026-10-03T18:00:00.000Z");
    const points: TimedValue[] = [
      { ts: t0, t: "a", value: 1 },
      { ts: t0 + 300_000, t: "b", value: 2 },
    ];
    expect(inferGapMs(points)).toBe(DEFAULT_SAMPLE_INTERVAL_MS * GAP_INTERVAL_MULTIPLIER);
  });

  it("falls back to 2×60s with fewer than two samples", () => {
    expect(inferGapMs([{ ts: 1, t: "a", value: 1 }])).toBe(DEFAULT_SAMPLE_INTERVAL_MS * GAP_INTERVAL_MULTIPLIER);
  });
});

describe("withGapBreaks", () => {
  it("inserts a null between sparse samples (>2× interval)", () => {
    const t0 = Date.parse("2026-10-03T18:24:00.000Z");
    const t1 = Date.parse("2026-10-03T18:25:00.000Z");
    const t2 = Date.parse("2026-10-03T18:57:00.000Z");
    const out = withGapBreaks([
      { ts: t0, t: "a", value: 1 },
      { ts: t1, t: "b", value: 2 },
      { ts: t2, t: "c", value: 3 },
    ]);
    expect(out.length).toBe(4);
    expect(out[0].value).toBe(1);
    expect(out[1].value).toBe(2);
    expect(out[2].value).toBe(null);
    expect(out[2].ts).toBe(t1 + 1);
    expect(out[3].value).toBe(3);
    expect(t2 - t1 >
        DEFAULT_SAMPLE_INTERVAL_MS * GAP_INTERVAL_MULTIPLIER).toBeTruthy();
  });

  it("does not break adjacent minute samples", () => {
    const t0 = Date.parse("2026-10-03T18:24:00.000Z");
    const t1 = Date.parse("2026-10-03T18:25:00.000Z");
    const out = withGapBreaks([
      { ts: t0, t: "a", value: 1 },
      { ts: t1, t: "b", value: 2 },
    ]);
    expect(out.length).toBe(2);
    expect(out.every((p) => p.value !== null)).toBe(true);
  });
});

describe("bridgeMissingSeriesValues", () => {
  it("interpolates undefined holes between numeric samples only", () => {
    const rows: Record<string, string | number | null>[] = [
      { ts: 0, demo: 10 },
      { ts: 1 },
      { ts: 2, demo: 30 },
    ];
    bridgeMissingSeriesValues(rows, ["demo"]);
    expect(rows[1].demo).toBe(20);
  });

  it("does not fill across explicit null", () => {
    const rows: Record<string, string | number | null>[] = [
      { ts: 0, demo: 10 },
      { ts: 1, demo: null },
      { ts: 2, demo: 30 },
    ];
    bridgeMissingSeriesValues(rows, ["demo"]);
    expect(rows[1].demo).toBe(null);
  });
});

describe("mergeTimedRows", () => {
  it("keeps series at true timestamps and gaps per series", () => {
    const t0 = Date.parse("2026-10-03T18:24:00.000Z");
    const t1 = Date.parse("2026-10-03T18:25:00.000Z");
    const t2 = Date.parse("2026-10-03T18:57:00.000Z");
    const rows = mergeTimedRows(
      [
        {
          key: "v0",
          points: [
            { ts: t0, t: "2026-10-03T18:24:00.000Z", value: 10 },
            { ts: t1, t: "2026-10-03T18:25:00.000Z", value: 11 },
            { ts: t2, t: "2026-10-03T18:57:00.000Z", value: 12 },
          ],
        },
        {
          key: "v1",
          points: [
            { ts: t1, t: "2026-10-03T18:25:00.000Z", value: 20 },
          ],
        },
      ],
      DEFAULT_SAMPLE_INTERVAL_MS * GAP_INTERVAL_MULTIPLIER,
    );
    const tsList = rows.map((r) => Number(r.ts));
    expect(tsList).toEqual([t0, t1, t1 + 1, t2]);
    expect(rows[0].v0).toBe(10);
    expect(rows[1].v0).toBe(11);
    expect(rows[1].v1).toBe(20);
    expect(rows[2].v0).toBe(null);
    expect(rows[3].v0).toBe(12);
    expect(rows[3].v1).toBe(undefined);
  });

  it("keeps dense multi-series connected (~60s scrapes)", () => {
    const t0 = Date.parse("2026-10-03T18:00:00.000Z");
    const points = (base: number): TimedValue[] =>
      [0, 1, 2, 3, 4].map((i) => ({
        ts: t0 + i * 60_000,
        t: `2026-10-03T18:0${i}:00.000Z`,
        value: base + i,
      }));
    const rows = mergeTimedRows([
      { key: "demo_api", points: points(10) },
      { key: "demo_web", points: points(20) },
    ]);
    expect(rows.length).toBe(5);
    for (let i = 0; i < rows.length; i++) {
      expect(isIsolatedSeriesPoint(rows, "demo_api", i)).toBe(false);
      expect(isIsolatedSeriesPoint(rows, "demo_web", i)).toBe(false);
    }
    expect(countSegments(rows, "demo_api")).toBe(1);
    expect(countSegments(rows, "demo_web")).toBe(1);
  });

  it("null on one series does not break others", () => {
    const t0 = Date.parse("2026-10-03T18:00:00.000Z");
    const rows = mergeTimedRows([
      {
        key: "demo_api",
        points: [0, 1, 2].map((i) => ({
          ts: t0 + i * 60_000,
          t: `a${i}`,
          value: 10 + i,
        })),
      },
      {
        key: "demo_idle",
        points: [
          { ts: t0, t: "b0", value: null },
          { ts: t0 + 60_000, t: "b1", value: null },
          { ts: t0 + 120_000, t: "b2", value: null },
        ],
      },
    ]);
    expect(countSegments(rows, "demo_api")).toBe(1);
    expect(rows.every((r) => r.demo_idle === null)).toBe(true);
  });

  it("true gap breaks only that series; neighbors stay connected", () => {
    const t0 = Date.parse("2026-10-03T18:00:00.000Z");
    const dense: TimedValue[] = [0, 1, 2, 3, 4, 5].map((i) => ({
      ts: t0 + i * 60_000,
      t: `d${i}`,
      value: i,
    }));
    // Samples at 0 and 5 min — exceeds 2×60s → sentinel on sparse only.
    const sparse: TimedValue[] = [
      { ts: t0, t: "s0", value: 100 },
      { ts: t0 + 5 * 60_000, t: "s5", value: 105 },
    ];
    const rows = mergeTimedRows(
      [
        { key: "demo_api", points: dense },
        { key: "demo_sparse", points: sparse },
      ],
      DEFAULT_SAMPLE_INTERVAL_MS * GAP_INTERVAL_MULTIPLIER,
    );
    expect(countSegments(rows, "demo_api")).toBe(1);
    expect(countSegments(rows, "demo_sparse")).toBe(2);
    expect(rows.some((r) => r.demo_sparse === null)).toBeTruthy();
    expect(rows.filter((r) => r.demo_sparse === null).every(
        (r) => typeof r.demo_api === "number",
      )).toBe(true);
  });

  it("connects downsampled cadence when gapMs is inferred", () => {
    const t0 = Date.parse("2026-10-03T18:00:00.000Z");
    // 180s spacing would exceed hard-coded 120s, but median×2 = 360s.
    const points: TimedValue[] = [0, 1, 2, 3].map((i) => ({
      ts: t0 + i * 180_000,
      t: `t${i}`,
      value: i,
    }));
    const rows = mergeTimedRows([{ key: "demo_api", points }]);
    expect(rows.length).toBe(4);
    expect(countSegments(rows, "demo_api")).toBe(1);
  });
});

function countSegments(
  rows: Record<string, string | number | null>[],
  key: string,
): number {
  let segments = 0;
  let inSeg = false;
  for (const row of rows) {
    const v = row[key];
    const numeric = typeof v === "number" && Number.isFinite(v);
    if (numeric) {
      if (!inSeg) {
        segments += 1;
        inSeg = true;
      }
    } else {
      inSeg = false;
    }
  }
  return segments;
}

describe("timeAxisTicks", () => {
  it("uses one-minute steps for a 15m window", () => {
    expect(tickStepMs(900_000)).toBe(60_000);
    const end = Date.parse("2026-10-03T19:00:00.000Z");
    const domain = windowDomain(900, end);
    const ticks = timeAxisTicks(domain);
    expect(ticks.length >= 14 && ticks.length <= 16).toBeTruthy();
    for (let i = 1; i < ticks.length; i++) {
      expect(ticks[i] - ticks[i - 1]).toBe(60_000);
    }
  });
});
