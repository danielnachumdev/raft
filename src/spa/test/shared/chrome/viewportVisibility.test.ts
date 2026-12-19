import { describe, expect, it } from "vitest";
import {
  intersectionObserverSupported,
  viewportVisible,
} from "../../../src/shared/chrome/viewportVisibility.ts";

describe("viewportVisible", () => {
  it("follows intersection once an element is observed", () => {
    const base = { observed: true, supported: true };
    expect(viewportVisible({ ...base, intersecting: true })).toBe(true);
    expect(viewportVisible({ ...base, intersecting: false })).toBe(false);
  });

  it("stays visible before the element mounts", () => {
    expect(viewportVisible({ observed: false, supported: true, intersecting: false })).toBe(true);
  });

  it("stays visible without IntersectionObserver", () => {
    expect(viewportVisible({ observed: true, supported: false, intersecting: false })).toBe(true);
  });
});

describe("intersectionObserverSupported", () => {
  it("is false under node (no DOM)", () => {
    expect(intersectionObserverSupported()).toBe(false);
  });
});
