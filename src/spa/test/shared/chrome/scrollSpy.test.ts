import { describe, expect, it } from "vitest";
import { activeSectionId } from "../../../src/shared/chrome/scrollSpy.ts";

const tops = (...values: number[]) =>
  values.map((top, i) => ({ id: `s${i}`, top }));

describe("activeSectionId", () => {
  it("picks the last section scrolled past the offset", () => {
    expect(activeSectionId(tops(-400, -20, 300), 100)).toBe("s1");
    expect(activeSectionId(tops(-400, 100, 300), 100)).toBe("s1");
  });

  it("falls back to the first section before any reaches the offset", () => {
    expect(activeSectionId(tops(200, 600), 100)).toBe("s0");
  });

  it("selects the last section at the bottom of the page", () => {
    expect(activeSectionId(tops(-400, -20, 300), 100, true)).toBe("s2");
  });

  it("returns null when there are no sections", () => {
    expect(activeSectionId([], 100)).toBe(null);
    expect(activeSectionId([], 100, true)).toBe(null);
  });
});
