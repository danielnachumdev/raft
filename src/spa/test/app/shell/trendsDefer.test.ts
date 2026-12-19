import { describe, expect, it } from "vitest";
import {
  trendsDeferDelayMs,
  trendsDeferPhase,
} from "../../../src/app/trendsDefer.ts";

describe("trendsDeferPhase", () => {
  it("stays blocked until status has painted", () => {
    expect(trendsDeferPhase(false, false)).toBe("blocked");
    expect(trendsDeferPhase(false, true)).toBe("blocked");
  });

  it("schedules after status then becomes ready after idle", () => {
    expect(trendsDeferPhase(true, false)).toBe("scheduled");
    expect(trendsDeferPhase(true, true)).toBe("ready");
  });
});

describe("trendsDeferDelayMs", () => {
  it("defers with a zero macrotask delay once status exists", () => {
    expect(trendsDeferDelayMs(false)).toBe(null);
    expect(trendsDeferDelayMs(true)).toBe(0);
  });
});
