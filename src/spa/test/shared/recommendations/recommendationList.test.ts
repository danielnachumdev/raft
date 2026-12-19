import { describe, expect, it } from "vitest";
import type { RecommendationItem } from "../../../src/shared/recommendations/types.ts";

describe("recommendation item shape", () => {
  it("accepts id title summary for shared kit consumers", () => {
    const item: RecommendationItem = {
      id: "any-service-oom",
      title: "Alert when any service is OOM-killed / crash-looping",
      summary: "Watch control.container_status for every App (target *).",
      kind: "state",
    };
    expect(item.id).toBe("any-service-oom");
    expect(item.title).toMatch(/OOM/);
  });
});
