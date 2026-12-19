import { describe, expect, it } from "vitest";
import { defaultPanels } from "../../../../src/features/trends/dashboard/model/index.ts";
import { graphCsvPayload } from "../../../../src/features/trends/export/graphExport.ts";
import { metricsAvailable, metricsSeries } from "../../../fixtures.ts";

describe("graphCsvPayload", () => {
  it("encodes visible series for a graph draft", () => {
    const config = { ...defaultPanels()[0], selected: ["demo-api"] };
    const payload = graphCsvPayload(config, {
      series: [
        metricsSeries("demo-api", "demo", [
          { t: "2026-10-19T12:00:00.000Z", cpu: 12 },
        ]),
        metricsSeries("demo-web", "demo", [
          { t: "2026-10-19T12:00:00.000Z", cpu: 8 },
        ]),
      ],
      available: [
        metricsAvailable("demo-api", "demo"),
        metricsAvailable("demo-web", "demo"),
      ],
    });
    expect(payload.series.map((s) => s.id)).toEqual(["demo-api"]);
    expect(payload.csv).toMatch(/cpu_percent|demo-api|12/);
    expect(payload.title.length).toBeGreaterThan(0);
  });
});
