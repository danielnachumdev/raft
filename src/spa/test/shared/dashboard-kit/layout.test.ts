import { describe, expect, it } from "vitest";
import {
  clampSpan,
  GRID_COLUMNS,
  gridCellClass,
  sizeToSpan,
  SPAN_FULL,
  SPAN_HALF,
  spanToSize,
} from "../../../src/shared/dashboard-kit/model/layout.ts";

describe("dashboard-kit layout", () => {
  it("maps half/full onto a 12-column span", () => {
    expect(sizeToSpan("half")).toBe(SPAN_HALF);
    expect(sizeToSpan("full")).toBe(SPAN_FULL);
    expect(SPAN_HALF).toBe(6);
    expect(SPAN_FULL).toBe(GRID_COLUMNS);
  });

  it("collapses spans back to v1 CSS tokens", () => {
    expect(spanToSize(1)).toBe("half");
    expect(spanToSize(6)).toBe("half");
    expect(spanToSize(7)).toBe("half");
    expect(spanToSize(12)).toBe("full");
    expect(gridCellClass("half")).toBe("is-half");
    expect(gridCellClass("full")).toBe("is-full");
  });

  it("clamps invalid spans", () => {
    expect(clampSpan(0)).toBe(1);
    expect(clampSpan(99)).toBe(12);
    expect(clampSpan(Number.NaN)).toBe(SPAN_HALF);
  });
});
