import { describe, expect, it } from "vitest";
import {
  applyVariablesToQuery,
  interpolateTitle,
  pinDraftToVariables,
  scopeFromVariables,
} from "../../../src/shared/dashboard-kit/model/variables.ts";

describe("dashboard-kit variables", () => {
  it("interpolates bound tokens and leaves unbound ones literal", () => {
    expect(interpolateTitle("CPU · ${service}", { service: "demo-api" })).toBe("CPU · demo-api");
    expect(interpolateTitle("${group} / ${service}", { group: "shop" })).toBe("shop / ${service}");
    expect(interpolateTitle("plain title", { service: "demo-api" })).toBe(
      "plain title",
    );
    expect(interpolateTitle("${service}", { service: "  " })).toBe("${service}");
  });

  it("pins a query to the embed service variable", () => {
    const bound = applyVariablesToQuery(
      {
        metricIds: ["cpu_percent"],
        viewMode: "avg_all",
        selected: null,
      },
      { service: "demo-api" },
    );
    expect(bound).toEqual({
      metricIds: ["cpu_percent"],
      viewMode: "per_service",
      selected: ["demo-api"],
    });
  });

  it("derives fetch scope and pins drafts", () => {
    expect(scopeFromVariables({ service: "demo-api" })).toEqual({
      services: ["demo-api"],
    });
    expect(scopeFromVariables({})).toEqual({});
    expect(applyVariablesToQuery(
      { metricIds: ["cpu_percent"], viewMode: "avg_all", selected: null },
      {},
    ).viewMode).toBe("avg_all");
    const draft = pinDraftToVariables(
      {
        title: "${service} CPU",
        metricIds: ["cpu_percent"],
        viewMode: "per_group",
        selected: null,
        size: "half",
      },
      { service: "demo-api" },
    );
    expect(draft.title).toBe("demo-api CPU");
    expect(draft.selected).toEqual(["demo-api"]);
    expect(draft.viewMode).toBe("per_service");
  });
});
