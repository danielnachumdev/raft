import { describe, expect, it } from "vitest";
import {
  filterLogLines,
  type LogFilter,
} from "../../../src/features/logs/model/logFilter.ts";
import { parseLogLine } from "../../../src/features/logs/model/logParse.ts";

const lines = [
  parseLogLine("app | 2024-01-01 ERROR database timeout"),
  parseLogLine("app | 2024-01-01 INFO request ok"),
  parseLogLine("app | 2024-01-01 WARN disk full"),
  parseLogLine("app | 2024-01-01 DEBUG probe"),
];

function apply(op: LogFilter["op"], values: string[]) {
  return filterLogLines(lines, { op, values }).map((l) => l.raw);
}

describe("filterLogLines", () => {
  it("returns all lines when values are empty", () => {
    expect(apply("contains_any", ["", "  "]).length).toBe(4);
  });

  it("contains all requires every needle", () => {
    expect(apply("contains_all", ["ERROR", "timeout"])).toEqual([
      "app | 2024-01-01 ERROR database timeout",
    ]);
    expect(apply("contains_all", ["ERROR", "disk"])).toEqual([]);
  });

  it("contains any keeps lines with at least one needle", () => {
    expect(apply("contains_any", ["ERROR", "WARN"])).toEqual([
      "app | 2024-01-01 ERROR database timeout",
      "app | 2024-01-01 WARN disk full",
    ]);
  });

  it("not contains all drops only lines that include every needle", () => {
    const kept = apply("not_contains_all", ["ERROR", "timeout"]);
    expect(kept.length).toBe(3);
    expect(!kept.some((l) => l.includes("ERROR database timeout"))).toBeTruthy();
  });

  it("not contains any keeps lines with none of the needles", () => {
    expect(apply("not_contains_any", ["ERROR", "WARN"])).toEqual([
      "app | 2024-01-01 INFO request ok",
      "app | 2024-01-01 DEBUG probe",
    ]);
  });

  it("matches case-insensitively in the raw line text", () => {
    expect(apply("contains_any", ["error"])).toEqual([
      "app | 2024-01-01 ERROR database timeout",
    ]);
  });
});
