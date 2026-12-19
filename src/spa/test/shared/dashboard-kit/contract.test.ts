import { describe, expect, it } from "vitest";
import type { DashboardKitContract } from "../../../src/shared/dashboard-kit/model/types.ts";
import { scopeFromVariables } from "../../../src/shared/dashboard-kit/model/variables.ts";

describe("dashboard-kit embed contract", () => {
  it("documents the overview embed shape used by Trends", () => {
    const overview: DashboardKitContract = {
      embedId: "trends",
      mode: "edit",
      chrome: { title: "Trends", showDashboardPicker: true },
    };
    expect(overview.embedId).toBe("trends");
    expect(overview.mode).toBe("edit");
    expect(overview.chrome?.showDashboardPicker).toBe(true);
  });

  it("documents the service embed shape reserved for follow-on migration", () => {
    const service: DashboardKitContract = {
      embedId: "service-trends",
      mode: "edit",
      variables: { service: "demo-api" },
      scope: scopeFromVariables({ service: "demo-api" }),
      chrome: {
        title: "Trends",
        subtitle: "demo-api",
        showDashboardPicker: false,
        downloadServices: ["demo-api"],
      },
    };
    expect(service.scope).toEqual({ services: ["demo-api"] });
    expect(service.chrome?.showDashboardPicker).toBe(false);
  });
});
