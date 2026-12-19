import { describe, expect, it } from "vitest";
import {
  isIsolatedSeriesPoint,
  isNumericPoint,
  isolatedPointIndices,
} from "../../../src/features/trends/chart/isolatedSeriesPoint.ts";

describe("isNumericPoint", () => {
  it("accepts finite numbers only", () => {
    expect(isNumericPoint(0)).toBe(true);
    expect(isNumericPoint(1.5)).toBe(true);
    expect(isNumericPoint(null)).toBe(false);
    expect(isNumericPoint(undefined)).toBe(false);
    expect(isNumericPoint(Number.NaN)).toBe(false);
    expect(isNumericPoint("1")).toBe(false);
  });
});

describe("isIsolatedSeriesPoint", () => {
  const key = "v0";

  it("is true for a lone numeric sample", () => {
    const rows = [{ [key]: 3 }];
    expect(isIsolatedSeriesPoint(rows, key, 0)).toBe(true);
  });

  it("is false when either neighbor is numeric", () => {
    const rows = [{ [key]: 1 }, { [key]: 2 }, { [key]: 3 }];
    expect(isIsolatedSeriesPoint(rows, key, 0)).toBe(false);
    expect(isIsolatedSeriesPoint(rows, key, 1)).toBe(false);
    expect(isIsolatedSeriesPoint(rows, key, 2)).toBe(false);
  });

  it("treats null gaps as isolating siblings", () => {
    const rows = [
      { [key]: 1 },
      { [key]: null },
      { [key]: 2 },
      { [key]: null },
      { [key]: 3 },
      { [key]: 4 },
    ];
    expect(isIsolatedSeriesPoint(rows, key, 0)).toBe(true);
    expect(isIsolatedSeriesPoint(rows, key, 1)).toBe(false);
    expect(isIsolatedSeriesPoint(rows, key, 2)).toBe(true);
    expect(isIsolatedSeriesPoint(rows, key, 4)).toBe(false);
    expect(isIsolatedSeriesPoint(rows, key, 5)).toBe(false);
  });

  it("ignores other series keys when checking neighbors", () => {
    const rows = [
      { v0: 1, v1: null },
      { v0: null, v1: 9 },
      { v0: 2, v1: null },
    ];
    expect(isIsolatedSeriesPoint(rows, "v0", 0)).toBe(true);
    expect(isIsolatedSeriesPoint(rows, "v1", 1)).toBe(true);
    expect(isIsolatedSeriesPoint(rows, "v0", 2)).toBe(true);
  });
});

describe("isolatedPointIndices", () => {
  it("is empty for a fully connected series", () => {
    const rows = [{ v: 1 }, { v: 2 }, { v: 3 }];
    expect(isolatedPointIndices(rows, "v").size).toBe(0);
  });

  it("lists only samples with no numeric neighbors", () => {
    const rows = [
      { v: 1 },
      { v: null },
      { v: 2 },
      { v: 3 },
      { v: null },
      { v: 4 },
    ];
    expect([...isolatedPointIndices(rows, "v")]).toEqual([0, 5]);
  });

  it("covers a single-sample series and missing keys", () => {
    expect([...isolatedPointIndices([{ v: 7 }], "v")]).toEqual([0]);
    expect(isolatedPointIndices([{ v: 7 }], "other").size).toBe(0);
    expect(isolatedPointIndices([], "v").size).toBe(0);
  });

  it("memoizes per rows array and series key", () => {
    const rows = [{ a: 1, b: null }, { a: null, b: 2 }];
    const first = isolatedPointIndices(rows, "a");
    expect(isolatedPointIndices(rows, "a")).toBe(first);
    expect(isolatedPointIndices(rows, "b")).not.toBe(first);
    expect(isolatedPointIndices([...rows], "a")).not.toBe(first);
  });
});
