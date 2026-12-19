import { describe, expect, it } from "vitest";
import {
  parseMemoryRatioPercent,
  parsePercent,
  statusTone,
  utilTone,
} from "../../../src/features/status/model/statusTone.ts";

describe("statusTone", () => {
  it("maps redeploying to warn (yellow chip)", () => {
    expect(statusTone("redeploying")).toBe("warn");
    expect(statusTone("Redeploying")).toBe("warn");
  });

  it("keeps known intentional idle tones", () => {
    expect(statusTone("scaled-to-zero")).toBe("idle");
    expect(statusTone("manual-stop")).toBe("idle");
  });

  it("maps remaining known statuses and falls back to muted", () => {
    expect(statusTone("running")).toBe("ok");
    expect(statusTone("starting")).toBe("warn");
    expect(statusTone("unhealthy")).toBe("bad");
    expect(statusTone("crash-looping")).toBe("bad");
    expect(statusTone("created")).toBe("muted");
    expect(statusTone("mystery")).toBe("muted");
  });
});

describe("parsePercent", () => {
  it("parses display percents and rejects placeholders", () => {
    expect(parsePercent("12.3%")).toBe(12.3);
    expect(parsePercent(" 8 % ")).toBe(8);
    expect(parsePercent("-")).toBe(null);
    expect(parsePercent("")).toBe(null);
    expect(parsePercent("12")).toBe(null);
  });
});

describe("parseMemoryRatioPercent", () => {
  it("converts used/limit quantities across units", () => {
    expect(parseMemoryRatioPercent("64MiB / 128MiB")).toBe(50);
    expect(parseMemoryRatioPercent("1GiB / 2GiB")).toBe(50);
    expect(parseMemoryRatioPercent("512KiB / 1MiB")).toBe(50);
    expect(parseMemoryRatioPercent("10B / 20B")).toBe(50);
  });

  it("rejects incomplete or zero-limit rows", () => {
    expect(parseMemoryRatioPercent("64MiB")).toBe(null);
    expect(parseMemoryRatioPercent("64MiB / 0MiB")).toBe(null);
    expect(parseMemoryRatioPercent("junk / 1MiB")).toBe(null);
  });
});

describe("utilTone", () => {
  it("bands utilization and ignores missing values", () => {
    expect(utilTone(null)).toBe(null);
    expect(utilTone(Number.NaN)).toBe(null);
    expect(utilTone(10)).toBe("ok");
    expect(utilTone(60)).toBe("warn");
    expect(utilTone(85)).toBe("hot");
  });
});
