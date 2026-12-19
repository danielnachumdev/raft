import { describe, expect, it } from "vitest";
import { defaultRangeState } from "../../../../src/features/trends/range/index.ts";
import {
  asDashboard,
  fromDashboard,
} from "../../../../src/features/trends/service/model/asDashboard.ts";

describe("service trends layout adapter", () => {
  it("round-trips a service layout through the dashboard shape", () => {
    const layout = {
      updatedAt: "2026-10-19T00:00:00.000Z",
      range: defaultRangeState(),
      panels: [],
    };
    const dash = asDashboard("demo-api", layout);
    expect(dash.id).toBe("demo-api");
    expect(dash.name).toBe("demo-api");
    expect(fromDashboard(dash)).toEqual(layout);
  });
});
