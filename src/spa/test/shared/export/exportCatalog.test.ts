import { describe, expect, it } from "vitest";
import { buildDownloadItems, type ExportOption } from "../../../src/shared/export/items.ts";
import { logsDownloadUrl, metricsDownloadUrl } from "../../../src/shared/export/urls.ts";

const logs: ExportOption[] = [
  {
    id: "txt",
    label: "Plain text",
    media_type: "text/plain; charset=utf-8",
    suffix: "txt",
  },
  {
    id: "json",
    label: "JSON",
    media_type: "application/json",
    suffix: "json",
  },
];

describe("buildDownloadItems", () => {
  it("maps catalog order into hrefs without hardcoding format ids", () => {
    const items = buildDownloadItems(logs, (id) => `/x?format=${id}`);
    expect(items.map((item) => item.id)).toEqual(["txt", "json"]);
    expect(items[0]?.href).toBe("/x?format=txt");
    expect(items[1]?.label).toBe("JSON");
  });

  it("includes a newly registered format without caller changes", () => {
    const extra: ExportOption = {
      id: "tsv",
      label: "TSV",
      media_type: "text/tab-separated-values",
      suffix: "tsv",
    };
    const items = buildDownloadItems([...logs, extra], (id) => id);
    expect(items[items.length - 1]?.id).toBe("tsv");
  });
});

describe("download urls", () => {
  it("builds logs and metrics query strings from format id", () => {
    expect(logsDownloadUrl("site", "json", 200)).toBe("/api/service/site/logs/download?format=json&tail=200");
    expect(metricsDownloadUrl({
        formatId: "csv",
        window: 3600,
        services: ["raft-gate", "site"],
      })).toBe("/api/metrics/download?format=csv&window=3600&services=raft-gate%2Csite");
  });
});
