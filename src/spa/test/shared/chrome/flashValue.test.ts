import { describe, expect, it } from "vitest";
import {
  bucketIntensity,
  compareDirection,
  directionalFlash,
  magnitudeIntensity,
  parseFlashNumber,
  solidFlash,
} from "../../../src/shared/chrome/flashValue.ts";

describe("compareDirection", () => {
  it("classifies up, down, and none", () => {
    expect(compareDirection(1, 2)).toBe("up");
    expect(compareDirection(5, 1)).toBe("down");
    expect(compareDirection(3, 3)).toBe("none");
  });

  it("treats non-finite inputs as none", () => {
    expect(compareDirection(Number.NaN, 1)).toBe("none");
    expect(compareDirection(1, Number.POSITIVE_INFINITY)).toBe("none");
  });
});

describe("bucketIntensity", () => {
  it("returns 0 below the first bucket", () => {
    expect(bucketIntensity(0.4, [1, 5, 20])).toBe(0);
    expect(bucketIntensity(0, [1, 5])).toBe(0);
  });

  it("steps intensity by bucket index", () => {
    expect(bucketIntensity(1, [1, 5, 20])).toBe(1 / 3);
    expect(bucketIntensity(5, [1, 5, 20])).toBe(2 / 3);
    expect(bucketIntensity(20, [1, 5, 20])).toBe(1);
    expect(bucketIntensity(100, [1, 5, 20])).toBe(1);
  });

  it("handles empty buckets", () => {
    expect(bucketIntensity(10, [])).toBe(0);
  });
});

describe("magnitudeIntensity", () => {
  it("scales linearly and clamps", () => {
    expect(magnitudeIntensity(0, 10)).toBe(0);
    expect(magnitudeIntensity(5, 10)).toBe(0.5);
    expect(magnitudeIntensity(20, 10)).toBe(1);
    expect(magnitudeIntensity(5, 0)).toBe(0);
  });
});

describe("parseFlashNumber", () => {
  it("parses numbers and leading numeric prefixes", () => {
    expect(parseFlashNumber(12.5)).toBe(12.5);
    expect(parseFlashNumber("12.3%")).toBe(12.3);
    expect(parseFlashNumber("128 MiB / 512 MiB")).toBe(128);
    expect(parseFlashNumber("-")).toBe(null);
    expect(parseFlashNumber(null)).toBe(null);
  });
});

describe("solidFlash", () => {
  it("emits when the value identity changes", () => {
    const mode = solidFlash({ color: "var(--accent)", intensity: 0.4 });
    expect(mode.signal(1, 1)).toBe(null);
    const hit = mode.signal(1, 2);
    expect(hit).toBeTruthy();
    expect(hit?.direction).toBe("none");
    expect(hit?.color).toBe("var(--accent)");
    expect(hit?.intensity).toBe(0.4);
  });
});

describe("directionalFlash", () => {
  it("picks up/down colors and bucket intensity", () => {
    const mode = directionalFlash({ buckets: [1, 5, 10] });
    const up = mode.signal(10, 12);
    expect(up).toBeTruthy();
    expect(up?.direction).toBe("up");
    expect(up?.color).toBe("var(--ok)");
    expect(up?.intensity).toBe(1 / 3);

    const down = mode.signal(20, 5);
    expect(down).toBeTruthy();
    expect(down?.direction).toBe("down");
    expect(down?.color).toBe("var(--danger)");
    expect(down?.intensity).toBe(1);
  });

  it("uses maxAbsDelta when buckets are omitted", () => {
    const mode = directionalFlash({ maxAbsDelta: 8 });
    const hit = mode.signal(0, 4);
    expect(hit).toBeTruthy();
    expect(hit?.intensity).toBe(0.5);
  });

  it("honors a custom intensity callback", () => {
    const mode = directionalFlash({
      intensity: () => 0.25,
    });
    const hit = mode.signal(1, 9);
    expect(hit).toBeTruthy();
    expect(hit?.intensity).toBe(0.25);
  });

  it("skips equal numeric values", () => {
    const mode = directionalFlash();
    expect(mode.signal("10%", "10%")).toBe(null);
  });
});
