import { describe, expect, it } from "vitest";
import {
  defaultLogFilter,
  isLogFilterActive,
  logFilterOpLabel,
  trimFilterValues,
} from "../../../src/features/logs/model/logFilter.ts";
import {
  parseLogLine,
  parseLogText,
} from "../../../src/features/logs/model/logParse.ts";

describe("parseLogLine", () => {
  it("extracts compose service, ISO timestamp, and severity", () => {
    const line = parseLogLine("demo-api | 2026-10-19T12:00:00Z ERROR boom");
    expect(line.service).toBe("demo-api");
    expect(line.timestamp).toBe("2026-10-19T12:00:00Z");
    expect(line.severity).toBe("error");
    expect(line.message).toBe("ERROR boom");
  });

  it("parses python timestamps and remaining severity words", () => {
    expect(parseLogLine("2026-10-19 12:00:00,123 WARNING disk").severity).toBe(
      "warn",
    );
    expect(parseLogLine("INFO ready").severity).toBe("info");
    expect(parseLogLine("DEBUG probe").severity).toBe("debug");
    expect(parseLogLine("plain").severity).toBe("unknown");
  });

  it("returns a placeholder line for an empty blob", () => {
    expect(parseLogText("")).toEqual([parseLogLine("")]);
    expect(parseLogText("a\nb")).toHaveLength(2);
  });
});

describe("log filter labels", () => {
  it("exposes defaults, labels, and active detection", () => {
    expect(defaultLogFilter()).toEqual({ op: "contains_any", values: [""] });
    expect(logFilterOpLabel("not_contains_all")).toBe("not contains all");
    expect(trimFilterValues([" a ", "", "b"])).toEqual(["a", "b"]);
    expect(isLogFilterActive({ op: "contains_any", values: ["  "] })).toBe(false);
    expect(isLogFilterActive({ op: "contains_any", values: ["err"] })).toBe(true);
  });
});
