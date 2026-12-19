import { describe, expect, it } from "vitest";
import {
  reconcileSelection,
  staleSelectionMessage,
} from "../../../../src/features/trends/dashboard/model/reconcile.ts";
import { graphView } from "../../../../src/features/trends/dashboard/model/fanout.ts";
import type { TrendsGraphDraft } from "../../../../src/features/trends/dashboard/model/types.ts";
import { metricsAvailable, metricsSeries } from "../../../fixtures.ts";

describe("reconcileSelection", () => {
  it("leaves selected null alone", () => {
    const got = reconcileSelection(null, ["demo-api"]);
    expect(got.selected).toBe(null);
    expect(got.missingIds).toEqual([]);
  });

  it("drops missing service ids and reports them", () => {
    const got = reconcileSelection(
      ["demo-api", "gone-svc", "demo-web"],
      ["demo-api", "demo-web"],
    );
    expect(got.selected).toEqual(["demo-api", "demo-web"]);
    expect(got.missingIds).toEqual(["gone-svc"]);
  });

  it("keeps an empty selection when every id is gone", () => {
    const got = reconcileSelection(["gone-a", "gone-b"], ["demo-api"]);
    expect(got.selected).toEqual([]);
    expect(got.missingIds).toEqual(["gone-a", "gone-b"]);
  });

  it("does not flag anything before the catalog has loaded", () => {
    const got = reconcileSelection(["demo-api"], []);
    expect(got.selected).toEqual(["demo-api"]);
    expect(got.missingIds).toEqual([]);
  });
});

describe("per-graph stale reconcile", () => {
  const graph = (
    selected: string[] | null,
    viewMode: TrendsGraphDraft["viewMode"] = "per_service",
  ): TrendsGraphDraft => ({
    title: "",
    metricIds: ["cpu_percent"],
    viewMode,
    selected,
    size: "half",
  });
  const t = "2026-10-15T12:00:00.000Z";
  const data = {
    series: [metricsSeries("demo-api", "shop", [{ t, cpu: 10 }])],
    available: [metricsAvailable("demo-api", "shop")],
  };

  it("reports stale ids on one graph without touching the others", () => {
    const stale = graphView(graph(["demo-api", "gone-svc"]), data);
    const fine = graphView(graph(null), data);
    expect(stale.staleMessage).toBe("1 saved service no longer available.");
    expect(stale.activeIds).toEqual(["demo-api"]);
    expect(fine.staleMessage).toBe(null);
  });

  it("reconciles group graphs against group ids", () => {
    const got = graphView(graph(["shop", "old-group"], "per_group"), data);
    expect(got.staleMessage).toBe("1 saved group no longer available.");
    expect(got.visible.map((s) => s.id)).toEqual(["group:shop"]);
  });
});

describe("staleSelectionMessage", () => {
  it("returns null when nothing is missing", () => {
    expect(staleSelectionMessage([], false)).toBe(null);
  });

  it("names services or groups in the notice", () => {
    expect(staleSelectionMessage(["a"], false)!).toMatch(/1 saved service/);
    expect(staleSelectionMessage(["a", "b"], true)!).toMatch(/2 saved groups/);
  });
});
