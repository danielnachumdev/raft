import { describe, expect, it } from "vitest";
import { chartLoadState } from "../../../src/features/trends/chart/chartLoadState.ts";

describe("chartLoadState", () => {
  it("is idle when not fetching", () => {
    expect(chartLoadState(false, false)).toBe("idle");
    expect(chartLoadState(false, true)).toBe("idle");
  });

  it("is cold when fetching with no prior samples", () => {
    expect(chartLoadState(true, false)).toBe("cold");
  });

  it("is refresh when fetching with prior samples on screen", () => {
    expect(chartLoadState(true, true)).toBe("refresh");
  });
});
