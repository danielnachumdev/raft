import { beforeEach, describe, expect, it } from "vitest";
import {
  defaultDashboard,
  defaultDashboardStore,
  defaultPanels,
  loadDashboardStore,
  parseDashboardStore,
  parseGraph,
  saveDashboardStore,
  TRENDS_DASHBOARDS_STORAGE_KEY,
} from "../../../../src/features/trends/dashboard/model/index.ts";
import { defaultRangeState } from "../../../../src/features/trends/range/index.ts";
import { installMemoryStorage } from "../memoryStorage.ts";

let memory: Map<string, string>;

describe("default dashboard layout", () => {
  it("ships six half-width, all-service graphs in a stable order", () => {
    const panels = defaultPanels();
    expect(panels.map((p) => p.metricIds)).toEqual([
        ["cpu_percent"],
        ["memory_used_percent"],
        ["rps"],
        ["duration_p95_ms"],
        ["status_4xx", "status_5xx"],
        ["network_rx_bytes", "network_tx_bytes"],
      ]);
    expect(panels.every((p) => p.size === "half" && p.selected === null)).toBeTruthy();
    expect(panels.every((p) => p.viewMode === "per_service")).toBeTruthy();
    expect(new Set(panels.map((p) => p.id)).size).toBe(panels.length);
  });

  it("returns fresh copies (no shared mutable state)", () => {
    const a = defaultPanels();
    a[0].metricIds.push("pids");
    expect(defaultPanels()[0].metricIds).toEqual(["cpu_percent"]);
  });

  it("defaults the Overview range to the 1h preset", () => {
    expect(defaultDashboard().range).toEqual(defaultRangeState());
  });
});

describe("dashboard store parse", () => {
  it("round-trips through localStorage", () => {
    memory = installMemoryStorage();
    const store = defaultDashboardStore(1_700_000_000_000);
    saveDashboardStore(store);
    expect(loadDashboardStore()).toEqual(store);
  });

  it("rejects corrupt or foreign payloads", () => {
    expect(parseDashboardStore(null)).toBe(null);
    expect(parseDashboardStore("nope")).toBe(null);
    expect(parseDashboardStore({ version: 1, dashboards: [] })).toBe(null);
    expect(parseDashboardStore({ version: 2, dashboards: [] })).toBe(null);
    expect(parseDashboardStore({ version: 2, dashboards: [{ id: "x", name: "" }] })).toBe(null);
  });

  it("drops invalid graphs, duplicate ids, and falls back activeId", () => {
    const d = defaultDashboard(1);
    const raw = {
      version: 2,
      activeId: "missing",
      dashboards: [
        { ...d, panels: [d.panels[0], d.panels[0], { id: "bad", size: "huge" }] },
        { ...d },
      ],
    };
    const got = parseDashboardStore(raw)!;
    expect(got.activeId).toBe(d.id);
    expect(got.dashboards.length).toBe(1);
    expect(got.dashboards[0].panels.map((p) => p.id)).toEqual([d.panels[0].id]);
  });

  it("filters unknown metrics and caps graphs at two metric types", () => {
    const g = parseGraph({
      id: "g",
      title: " t ",
      metricIds: ["cpu_percent", "bogus", "rps", "network_rx_bytes"],
      viewMode: "per_service",
      selected: null,
      size: "full",
    })!;
    expect(g.title).toBe("t");
    expect(g.metricIds).toEqual(["cpu_percent", "rps"]);
  });
});

describe("dashboard store load", () => {
  beforeEach(() => {
    memory = installMemoryStorage();
  });

  it("starts with the Overview dashboard when nothing is stored", () => {
    const got = loadDashboardStore();
    expect(got.dashboards.length).toBe(1);
    expect(got.dashboards[0].name).toBe("Overview");
    expect(got.activeId).toBe(got.dashboards[0].id);
  });

  it("falls back to defaults on corrupt JSON", () => {
    memory.set(TRENDS_DASHBOARDS_STORAGE_KEY, "{not-json");
    expect(loadDashboardStore().dashboards[0].name).toBe("Overview");
  });
});
