import { describe, expect, it } from "vitest";
import {
  formatBytes,
  formatCount,
  formatDuration,
  formatPercent,
  relativeTime,
  urlLabel,
} from "../../src/shared/format.ts";

describe("urlLabel", () => {
  it("drops the scheme and a bare trailing slash", () => {
    expect(urlLabel("https://demo.example.com/")).toBe("demo.example.com");
    expect(urlLabel("http://127.0.0.1:8080")).toBe("127.0.0.1:8080");
    expect(urlLabel("tcp://192.0.2.10:5432")).toBe("192.0.2.10:5432");
  });

  it("keeps paths beyond the root", () => {
    expect(urlLabel("https://demo.example.com/app/")).toBe("demo.example.com/app");
    expect(urlLabel("demo.example.com")).toBe("demo.example.com");
  });
});

describe("formatBytes", () => {
  it("scales to binary units", () => {
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(1536)).toBe("1.5 KiB");
    expect(formatBytes(134217728)).toBe("128 MiB");
    expect(formatBytes(3 * 1024 ** 3)).toBe("3.0 GiB");
  });

  it("renders missing values as a dash", () => {
    expect(formatBytes(null)).toBe("-");
    expect(formatBytes(undefined)).toBe("-");
    expect(formatBytes(-1)).toBe("-");
  });
});

describe("formatDuration", () => {
  it("keeps the two largest units", () => {
    expect(formatDuration(93784)).toBe("1d 2h");
    expect(formatDuration(3725)).toBe("1h 2m");
    expect(formatDuration(42)).toBe("42s");
    expect(formatDuration(0)).toBe("0s");
  });

  it("skips empty middle units", () => {
    expect(formatDuration(86400 + 5)).toBe("1d 5s");
  });

  it("renders missing values as a dash", () => {
    expect(formatDuration(null)).toBe("-");
  });
});

describe("formatPercent / formatCount", () => {
  it("formats finite values", () => {
    expect(formatPercent(12.345)).toBe("12.3%");
    expect(formatCount(12345)).toBe("12,345");
  });

  it("renders missing values as a dash", () => {
    expect(formatPercent(null)).toBe("-");
    expect(formatCount(undefined)).toBe("-");
  });
});

describe("relativeTime", () => {
  const now = Date.parse("2026-10-19T12:00:00Z");
  it("buckets seconds, minutes, hours, and days", () => {
    expect(relativeTime("2026-10-19T11:59:58Z", now)).toBe("just now");
    expect(relativeTime("2026-10-19T11:59:18Z", now)).toBe("42s ago");
    expect(relativeTime("2026-10-19T11:55:00Z", now)).toBe("5m ago");
    expect(relativeTime("2026-10-19T09:00:00Z", now)).toBe("3h ago");
    expect(relativeTime("2026-10-17T12:00:00Z", now)).toBe("2d ago");
  });

  it("passes through unparseable input", () => {
    expect(relativeTime("soon", now)).toBe("soon");
  });
});
