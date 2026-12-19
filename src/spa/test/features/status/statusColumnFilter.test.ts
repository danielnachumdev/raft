import { describe, expect, it } from "vitest";
import {
  activeColumnFilterEntries,
  columnValueKind,
  defaultFilterOp,
  filterOpLabel,
  isActiveColumnFilter,
  matchColumnFilter,
  normalizeColumnFilters,
  operatorsFor,
} from "../../../src/features/status/model/statusColumnFilter.ts";
import { statusRow } from "../../helpers/statusRow.ts";

const row = statusRow({
  service: "demo-api",
  name: "Demo API",
  cpu: "42.0%",
  memory: "64.0MiB / 128.0MiB",
});

describe("column filter metadata", () => {
  it("classifies numeric columns and default operators", () => {
    expect(columnValueKind("cpu")).toBe("numeric");
    expect(columnValueKind("name")).toBe("string");
    expect(operatorsFor("memory")).toContain("gt");
    expect(operatorsFor("status")).toContain("contains");
    expect(defaultFilterOp("cpu")).toBe("equals");
    expect(defaultFilterOp("name")).toBe("contains");
    expect(filterOpLabel("not_equals")).toBe("does not equal");
  });

  it("treats blank values as inactive", () => {
    expect(isActiveColumnFilter({ op: "contains", value: "  " })).toBe(false);
    expect(isActiveColumnFilter({ op: "contains", value: "api" })).toBe(true);
    expect(
      activeColumnFilterEntries({
        name: { op: "contains", value: "api" },
        cpu: { op: "gt", value: "" },
      }),
    ).toEqual([{ key: "name", filter: { op: "contains", value: "api" } }]);
  });
});

describe("matchColumnFilter", () => {
  it("matches string operators case-insensitively", () => {
    expect(
      matchColumnFilter(row, "name", { op: "contains", value: "demo" }),
    ).toBe(true);
    expect(
      matchColumnFilter(row, "name", { op: "equals", value: "demo api" }),
    ).toBe(true);
    expect(
      matchColumnFilter(row, "name", { op: "not_equals", value: "other" }),
    ).toBe(true);
    expect(
      matchColumnFilter(row, "name", { op: "starts_with", value: "demo" }),
    ).toBe(true);
    expect(matchColumnFilter(row, "name", { op: "contains", value: "  " })).toBe(
      true,
    );
  });

  it("compares numeric cpu and memory cells", () => {
    expect(matchColumnFilter(row, "cpu", { op: "gt", value: "40" })).toBe(true);
    expect(matchColumnFilter(row, "cpu", { op: "lt", value: "40" })).toBe(false);
    expect(matchColumnFilter(row, "cpu", { op: "equals", value: "42%" })).toBe(
      true,
    );
    expect(
      matchColumnFilter(row, "memory", { op: "not_equals", value: "10" }),
    ).toBe(true);
  });

  it("falls back to substring match when numbers cannot be parsed", () => {
    const junk = statusRow({ service: "demo-api", cpu: "n/a" });
    expect(matchColumnFilter(junk, "cpu", { op: "gt", value: "n/" })).toBe(true);
  });
});

describe("normalizeColumnFilters", () => {
  it("keeps valid stored filters and drops junk", () => {
    expect(normalizeColumnFilters(null)).toEqual({});
    expect(
      normalizeColumnFilters({
        name: { op: "contains", value: "api" },
        cpu: { op: "gt", value: "10" },
        nope: { op: "contains", value: "x" },
        status: { op: "gt", value: "running" },
        role: { op: "equals", value: "  " },
        group: "bad",
      }),
    ).toEqual({
      name: { op: "contains", value: "api" },
      cpu: { op: "gt", value: "10" },
    });
  });
});
