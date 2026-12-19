import { describe, expect, it } from "vitest";
import {
  fromDatetimeLocal,
  toDatetimeLocal,
} from "../../../../src/features/trends/range/datetime.ts";

describe("datetime-local helpers", () => {
  it("round-trips a local wall-clock value", () => {
    const ms = new Date(2026, 9, 19, 8, 5).getTime();
    const local = toDatetimeLocal(ms);
    expect(local).toBe("2026-10-19T08:05");
    expect(fromDatetimeLocal(local)).toBe(ms);
  });

  it("rejects blank or unparsable input", () => {
    expect(fromDatetimeLocal("")).toBe(null);
    expect(fromDatetimeLocal("   ")).toBe(null);
    expect(fromDatetimeLocal("not-a-date")).toBe(null);
  });
});
