import { describe, expect, it } from "vitest";
import {
  BADGE_OVERFLOW,
  formatInboxBadge,
} from "../../../src/features/inbox/badgeFormat.ts";

describe("formatInboxBadge", () => {
  it("hides at zero and caps above 99 as +99", () => {
    expect(formatInboxBadge(0)).toBe(null);
    expect(formatInboxBadge(-1)).toBe(null);
    expect(formatInboxBadge(1)).toBe("1");
    expect(formatInboxBadge(99)).toBe("99");
    expect(formatInboxBadge(100)).toBe(BADGE_OVERFLOW);
    expect(formatInboxBadge(250)).toBe("+99");
  });
});
