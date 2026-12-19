import { describe, expect, it } from "vitest";
import {
  applyColumnResize,
  clampColumnWidth,
  defaultColumnWidths,
  MAX_COLUMN_WIDTH,
  MIN_COLUMN_WIDTH,
  tableMinWidth,
} from "../../../src/features/service/httpRequests/columnResize.ts";
import {
  httpRequestsEmptyLabel,
  httpRequestsIdleHint,
  isIdleContainerStatus,
} from "../../../src/features/service/httpRequests/emptyState.ts";
import {
  formatLatencyMs,
  formatRequestTime,
  formatRequestTimeFull,
  httpStatusChipClass,
  statusToneForCode,
} from "../../../src/features/service/httpRequests/statusClass.ts";

describe("HTTP request empty / idle copy", () => {
  it("treats scaled-to-zero and stopped as idle containers", () => {
    expect(isIdleContainerStatus("scaled-to-zero")).toBe(true);
    expect(isIdleContainerStatus("not running")).toBe(true);
    expect(isIdleContainerStatus("running")).toBe(false);
  });

  it("distinguishes retained-empty from ordinary empty", () => {
    expect(httpRequestsEmptyLabel({ scaledToZero: true, idleContainer: false })).toMatch(/retained HTTP requests/);
    expect(httpRequestsEmptyLabel({ scaledToZero: false, idleContainer: true })).toMatch(/retained HTTP requests/);
    expect(httpRequestsEmptyLabel({ scaledToZero: false, idleContainer: false })).toBe("No recent HTTP requests for this service.");
  });

  it("scaled hint says past rows still appear", () => {
    const hint = httpRequestsIdleHint({
      scaledToZero: true,
      idleContainer: false,
    });
    expect(String(hint)).toMatch(/past edge requests still appear/i);
    expect(
      httpRequestsIdleHint({ scaledToZero: false, idleContainer: true }),
    ).toMatch(/not running/i);
    expect(
      httpRequestsIdleHint({ scaledToZero: false, idleContainer: false }),
    ).toBe(null);
  });
});

describe("HTTP request inspection helpers", () => {
  it("tones status classes", () => {
    expect(statusToneForCode(200)).toBe("ok");
    expect(statusToneForCode(301)).toBe("warn");
    expect(statusToneForCode(404)).toBe("bad");
    expect(statusToneForCode(500)).toBe("bad");
    expect(statusToneForCode(100)).toBe("muted");
    expect(httpStatusChipClass("ok")).toContain("chip-ok");
    expect(httpStatusChipClass("warn")).toContain("chip-warn");
    expect(httpStatusChipClass("bad")).toContain("chip-bad");
    expect(httpStatusChipClass("muted")).toBe("chip http-requests-status");
    expect(formatLatencyMs(Number.NaN)).toBe("—");
  });

  it("formats latency and missing time", () => {
    expect(formatLatencyMs(1.2)).toBe("1.2 ms");
    expect(formatLatencyMs(42.6)).toBe("43 ms");
    expect(formatRequestTime(null)).toBe("—");
    expect(formatRequestTime("later")).toBe("later");
    const now = Date.parse("2026-10-19T12:00:00Z");
    expect(formatRequestTime("2026-10-19T11:59:30Z", now)).toMatch(/\d{2}.\d{2}.\d{2}/);
    expect(formatRequestTime("2026-10-10T11:59:30Z", now)).not.toBe(formatRequestTime("2026-10-19T11:59:30Z", now));
    expect(formatRequestTimeFull(null)).toBe("");
    expect(formatRequestTimeFull("later")).toBe("later");
    expect(formatRequestTimeFull("2026-10-19T11:59:30Z").length > 0).toBeTruthy();
  });
});

describe("HTTP request column resize helpers", () => {
  it("clamps widths to min and max", () => {
    expect(clampColumnWidth(10)).toBe(MIN_COLUMN_WIDTH);
    expect(clampColumnWidth(9000)).toBe(MAX_COLUMN_WIDTH);
    expect(clampColumnWidth(120.4)).toBe(120);
    expect(clampColumnWidth(Number.NaN)).toBe(MIN_COLUMN_WIDTH);
  });

  it("applies horizontal drag delta to one column", () => {
    const start = defaultColumnWidths();
    const next = applyColumnResize(start, "ua", start.ua, 80);
    expect(next.ua).toBe(start.ua + 80);
    expect(next.path).toBe(start.path);
  });

  it("sums column widths for table min-width / horizontal scroll", () => {
    const widths = defaultColumnWidths();
    expect(tableMinWidth(widths)).toBe(Object.values(widths).reduce((a, b) => a + b, 0));
  });
});
