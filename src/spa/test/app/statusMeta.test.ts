import { describe, expect, it } from "vitest";
import { statusMetaLabel } from "../../src/app/statusMeta.ts";

const NOW = Date.parse("2026-10-19T12:00:00.000Z");

describe("statusMetaLabel", () => {
  it("prefers the updating label", () => {
    expect(statusMetaLabel({ updating: true, fetchedAt: NOW, now: NOW })).toBe(
      "Updating…",
    );
  });

  it("returns null before the first successful fetch", () => {
    expect(
      statusMetaLabel({ updating: false, fetchedAt: null, now: NOW }),
    ).toBe(null);
  });

  it("formats freshness buckets from seconds through hours", () => {
    expect(
      statusMetaLabel({ updating: false, fetchedAt: NOW - 2_000, now: NOW }),
    ).toBe("Updated just now");
    expect(
      statusMetaLabel({ updating: false, fetchedAt: NOW - 12_000, now: NOW }),
    ).toBe("Updated 12s ago");
    expect(
      statusMetaLabel({ updating: false, fetchedAt: NOW - 180_000, now: NOW }),
    ).toBe("Updated 3m ago");
    expect(
      statusMetaLabel({
        updating: false,
        fetchedAt: NOW - 7_200_000,
        now: NOW,
      }),
    ).toBe("Updated 2h ago");
  });

  it("clamps future timestamps to just now", () => {
    expect(
      statusMetaLabel({ updating: false, fetchedAt: NOW + 5_000, now: NOW }),
    ).toBe("Updated just now");
  });
});
