import { describe, expect, it } from "vitest";
import {
  showSkeleton,
  surfaceLoadState,
} from "../../../src/shared/chrome/skeleton/surfaceLoadState.ts";

describe("surfaceLoadState", () => {
  it("is idle when not fetching", () => {
    expect(surfaceLoadState(false, false)).toBe("idle");
    expect(surfaceLoadState(false, true)).toBe("idle");
  });

  it("is cold when fetching with no prior data", () => {
    expect(surfaceLoadState(true, false)).toBe("cold");
  });

  it("is refresh when fetching with prior data on screen", () => {
    expect(surfaceLoadState(true, true)).toBe("refresh");
  });
});

describe("showSkeleton", () => {
  it("only shows skeleton on cold load", () => {
    expect(showSkeleton(true, false)).toBe(true);
    expect(showSkeleton(true, true)).toBe(false);
    expect(showSkeleton(false, false)).toBe(false);
    expect(showSkeleton(false, true)).toBe(false);
  });
});
