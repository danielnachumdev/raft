import { describe, expect, it } from "vitest";
import type { MetricsSeries } from "../../../../src/shared/api/index.ts";
import {
  columnsForExport,
  encodeMetricsCsv,
  escapeCsv,
  SERVER_METRICS_CSV_COLUMNS,
} from "../../../../src/features/trends/export/metricsCsv.ts";
import { graphCsvPayload } from "../../../../src/features/trends/export/graphExport.ts";
import type { TrendsGraphDraft } from "../../../../src/features/trends/dashboard/model/types.ts";

const site: MetricsSeries = {
  id: "demo-api",
  label: "demo-api",
  kind: "container",
  role: "app",
  group: "demo",
  points: [
    {
      t: "2026-01-01T00:00:00+00:00",
      cpu_percent: 1.5,
      memory_used_percent: 10,
      rps: 42,
    },
  ],
};

const other: MetricsSeries = {
  id: "raft-gate",
  label: "raft-gate",
  kind: "container",
  role: "gate",
  group: null,
  points: [
    {
      t: "2026-01-01T00:00:00+00:00",
      cpu_percent: 0.2,
      rps: 1,
    },
  ],
};

describe("encodeMetricsCsv", () => {
  it("matches the server resource header when no extras", () => {
    const text = encodeMetricsCsv([site]);
    const header = text.split("\n", 1)[0] ?? "";
    expect(header).toBe(SERVER_METRICS_CSV_COLUMNS.join(","));
    expect(text).toMatch(/demo-api,demo-api,container,app,demo,1.5,10/);
  });

  it("appends HTTP metric columns after the server dialect", () => {
    const text = encodeMetricsCsv([site], { extraPointKeys: ["rps"] });
    const header = text.split("\n", 1)[0] ?? "";
    expect(header.startsWith(SERVER_METRICS_CSV_COLUMNS.join(","))).toBeTruthy();
    expect(header.endsWith(",rps")).toBeTruthy();
    expect(text).toMatch(/,42\n/);
  });

  it("scopes rows to the series list passed in", () => {
    const text = encodeMetricsCsv([site]);
    expect(text.includes("demo-api")).toBeTruthy();
    expect(text.includes("raft-gate")).toBe(false);
  });

  it("escapes commas and quotes in cells", () => {
    expect(escapeCsv('a,b')).toBe('"a,b"');
    expect(escapeCsv('say "hi"')).toBe('"say ""hi"""');
  });
});

describe("columnsForExport", () => {
  it("dedupes extras and skips resource keys already in the dialect", () => {
    expect(columnsForExport(["rps", "rps", "cpu_percent"])).toEqual([
      ...SERVER_METRICS_CSV_COLUMNS,
      "rps",
    ]);
  });
});

describe("graphCsvPayload", () => {
  it("exports only the graph's visible series and metric extras", () => {
    const draft: TrendsGraphDraft = {
      title: "CPU",
      metricIds: ["cpu_percent"],
      viewMode: "per_service",
      selected: ["demo-api"],
      size: "half",
    };
    const available = [
      {
        id: "demo-api",
        label: "demo-api",
        kind: "container",
        role: "app",
        group: "demo",
      },
      {
        id: "raft-gate",
        label: "raft-gate",
        kind: "container",
        role: "gate",
        group: null,
      },
    ];
    const { series, csv, title } = graphCsvPayload(draft, {
      series: [site, other],
      available,
    });
    expect(title).toBe("CPU");
    expect(series.map((s) => s.id)).toEqual(["demo-api"]);
    expect(csv.includes("demo-api")).toBeTruthy();
    expect(csv.includes("raft-gate")).toBe(false);
    expect(csv.split("\n", 1)[0]).toBe(SERVER_METRICS_CSV_COLUMNS.join(","));
  });

  it("adds rps column for an HTTP graph", () => {
    const draft: TrendsGraphDraft = {
      title: "Request rate",
      metricIds: ["rps"],
      viewMode: "per_service",
      selected: null,
      size: "half",
    };
    const available = [
      {
        id: "demo-api",
        label: "demo-api",
        kind: "container",
        role: "app",
        group: "demo",
      },
    ];
    const { csv } = graphCsvPayload(draft, {
      series: [site],
      available,
    });
    expect((csv.split("\n", 1)[0] ?? "").endsWith(",rps")).toBeTruthy();
    expect(csv).toMatch(/,42\n/);
  });
});
