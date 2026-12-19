import { describe, expect, it } from "vitest";
import {
  defaultPanelKind,
  graphFromPanelQuery,
  isRenderableKind,
  panelQueryFromGraph,
  planesForQueries,
  resolvePanelView,
} from "../../../src/shared/dashboard-kit/model/query.ts";
import type { MetricsPanelQuery } from "../../../src/shared/dashboard-kit/model/types.ts";
import { defaultPanels } from "../../../src/features/trends/dashboard/model/index.ts";
import type { MetricsSeries } from "../../../src/shared/api/index.ts";
import { metricsAvailable } from "../../fixtures.ts";

const T1 = "2026-10-15T12:00:00.000Z";
const T2 = "2026-10-15T12:01:00.000Z";

function series(id: string, fields: Record<string, number>[]): MetricsSeries {
  return {
    id,
    label: id,
    kind: "container",
    role: "app",
    group: "shop",
    points: fields.map((f, i) => ({ t: i === 0 ? T1 : T2, ...f })),
  };
}

describe("dashboard-kit query model", () => {
  it("lifts a graph draft into a first-class query", () => {
    const q = panelQueryFromGraph({
      metricIds: ["cpu_percent", "rps"],
      viewMode: "per_service",
      selected: ["demo-api"],
    });
    expect(q).toEqual({
      metricIds: ["cpu_percent", "rps"],
      viewMode: "per_service",
      selected: ["demo-api"],
    });
  });

  it("unions planes once for the shared fetch (same as #238)", () => {
    const queries = defaultPanels().map((p) => panelQueryFromGraph(p));
    expect(planesForQueries(queries)).toEqual(["resources", "http"]);
    const httpOnly: MetricsPanelQuery[] = [
      { metricIds: ["rps"], viewMode: "per_service", selected: null },
    ];
    expect(planesForQueries(httpOnly)).toEqual(["http"]);
  });

  it("resolves a query against shared plane data", () => {
    const data = {
      series: [
        series("demo-api", [{ cpu_percent: 10 }, { cpu_percent: 30 }]),
        series("demo-web", [{ cpu_percent: 20 }, { cpu_percent: 50 }]),
      ],
      available: [
        metricsAvailable("demo-api", "shop"),
        metricsAvailable("demo-web", "shop"),
      ],
    };
    const view = resolvePanelView(
      { metricIds: ["cpu_percent"], viewMode: "per_service", selected: ["demo-api"] },
      data,
    );
    expect(view.visible.map((s) => s.id)).toEqual(["demo-api"]);
  });

  it("treats timeseries as the only renderable kind in v1", () => {
    expect(defaultPanelKind()).toBe("timeseries");
    expect(isRenderableKind(undefined)).toBe(true);
    expect(isRenderableKind("timeseries")).toBe(true);
    expect(isRenderableKind("stat")).toBe(false);
  });

  it("writes a kit query back onto a graph draft", () => {
    const base = defaultPanels()[0]!;
    const next = graphFromPanelQuery(
      {
        metricIds: ["rps"],
        viewMode: "avg_all",
        selected: ["demo-api"],
      },
      base,
    );
    expect(next.metricIds).toEqual(["rps"]);
    expect(next.viewMode).toBe("avg_all");
    expect(next.selected).toEqual(["demo-api"]);
    expect(graphFromPanelQuery({ ...panelQueryFromGraph(base), selected: null }, base).selected).toBe(null);
  });
});

