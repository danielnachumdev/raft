import { describe, expect, it } from "vitest";
import {
  applyView,
  parseUptimeSeconds,
} from "../../../src/features/status/model/statusPanelView.ts";
import { statusRow } from "../../helpers/statusRow.ts";

const rows = [
  statusRow({
    service: "demo-web",
    name: "demo-web",
    cpu: "10%",
    memory: "10MiB / 100MiB",
    uptime: "2h",
    depends_on: ["demo-api"],
  }),
  statusRow({
    service: "demo-api",
    name: "demo-api",
    cpu: "40%",
    memory: "50MiB / 100MiB",
    uptime: "1d 1h",
  }),
  statusRow({
    service: "demo-db",
    name: "demo-db",
    cpu: "-",
    memory: "-",
    uptime: "-",
  }),
];

describe("parseUptimeSeconds", () => {
  it("parses compact and unit display strings", () => {
    expect(parseUptimeSeconds("45s")).toBe(45);
    expect(parseUptimeSeconds("1.5s")).toBe(1.5);
    expect(parseUptimeSeconds("1h 1m")).toBe(3660);
    expect(parseUptimeSeconds("1d 1h 1m")).toBe(90060);
    expect(parseUptimeSeconds("-")).toBe(null);
    expect(parseUptimeSeconds("later")).toBe(null);
  });
});

describe("applyView", () => {
  it("filters then nests by depends_on when unsorted", () => {
    const visible = applyView(rows, {
      sortKey: null,
      sortDir: "asc",
      columnFilters: { name: { op: "starts_with", value: "demo-a" } },
    });
    expect(visible.map((r) => r.service)).toEqual(["demo-api"]);
  });

  it("keeps depends_on nesting for the unfiltered table", () => {
    const visible = applyView(rows, {
      sortKey: null,
      sortDir: "asc",
      columnFilters: {},
    });
    expect(visible.map((r) => r.service)).toEqual([
      "demo-db",
      "demo-web",
      "demo-api",
    ]);
    expect(visible.find((r) => r.service === "demo-api")?.treeDepth).toBe(1);
  });

  it("sorts numeric and uptime columns with missing values last on ascending", () => {
    const byCpu = applyView(rows, {
      sortKey: "cpu",
      sortDir: "asc",
      columnFilters: {},
    });
    expect(byCpu.map((r) => r.service)).toEqual([
      "demo-web",
      "demo-api",
      "demo-db",
    ]);
    const byUptime = applyView(rows, {
      sortKey: "uptime",
      sortDir: "asc",
      columnFilters: {},
    });
    expect(byUptime.map((r) => r.service)).toEqual([
      "demo-web",
      "demo-api",
      "demo-db",
    ]);
    const byMemory = applyView(rows, {
      sortKey: "memory",
      sortDir: "asc",
      columnFilters: {},
    });
    expect(byMemory.map((r) => r.service)).toEqual([
      "demo-web",
      "demo-api",
      "demo-db",
    ]);
  });

  it("sorts string columns case-insensitively", () => {
    const byName = applyView(rows, {
      sortKey: "name",
      sortDir: "asc",
      columnFilters: {},
    });
    expect(byName.map((r) => r.name)).toEqual([
      "demo-api",
      "demo-db",
      "demo-web",
    ]);
  });
});
