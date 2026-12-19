import { describe, expect, it } from "vitest";
import {
  activeDashboard,
  addPanel,
  createDashboard,
  defaultDashboard,
  defaultDashboardStore,
  deleteDashboard,
  duplicatePanel,
  insertPanel,
  movePanel,
  movePanelTo,
  removePanel,
  renameDashboard,
  resizePanel,
  restoreDefaultPanels,
  setActiveDashboard,
  setDashboardRange,
  suggestDashboardName,
  updateActive,
  updatePanel,
  type TrendsDashboard,
  type TrendsGraphDraft,
} from "../../../../src/features/trends/dashboard/model/index.ts";

const draft = (over: Partial<TrendsGraphDraft> = {}): TrendsGraphDraft => ({
  title: "Demo",
  metricIds: ["pids"],
  viewMode: "avg_all",
  selected: ["demo-api"],
  size: "full",
  ...over,
});

const ids = (d: TrendsDashboard) => d.panels.map((p) => p.id);
const base = () => defaultDashboard(0);

describe("graph reducers", () => {
  it("adds a graph at the end and clones the draft", () => {
    const src = draft();
    const d = addPanel(base(), src, "g-new");
    expect(ids(d).at(-1)).toBe("g-new");
    src.metricIds.push("rps");
    expect(d.panels.at(-1)!.metricIds).toEqual(["pids"]);
    expect(d.updatedAt).not.toBe(base().updatedAt);
  });

  it("edits a graph in place, keeping its id and slot", () => {
    const d = updatePanel(base(), "requests", draft({ title: "Edited" }));
    expect(d.panels[2].id).toBe("requests");
    expect(d.panels[2].title).toBe("Edited");
    expect(d.panels.length).toBe(base().panels.length);
  });

  it("removes and re-inserts at the original index (undo)", () => {
    const original = base();
    const removed = removePanel(original, "latency");
    expect(!ids(removed).includes("latency")).toBeTruthy();
    const back = insertPanel(removed, original.panels[3], 3);
    expect(ids(back)).toEqual(ids(original));
    expect(insertPanel(back, original.panels[3], 0)).toBe(back);
  });

  it("duplicates right after the source with a copy title", () => {
    const d = duplicatePanel(base(), "cpu", "cpu-2");
    expect(ids(d).slice(0, 2)).toEqual(["cpu", "cpu-2"]);
    expect(d.panels[1].title).toBe("CPU (copy)");
    expect(duplicatePanel(base(), "missing", "x").panels.length).toBe(6);
  });

  it("moves by delta with clamping at the edges", () => {
    expect(ids(movePanel(base(), "memory", -1)).slice(0, 2)).toEqual(["memory", "cpu"]);
    expect(ids(movePanel(base(), "cpu", -1))).toEqual(ids(base()));
    expect(ids(movePanel(base(), "cpu", 99)).at(-1)).toBe("cpu");
  });

  it("drag-drops into the target slot", () => {
    const d = movePanelTo(base(), "network", "cpu");
    expect(ids(d).slice(0, 2)).toEqual(["network", "cpu"]);
    const down = movePanelTo(base(), "cpu", "latency");
    expect(ids(down)[3]).toBe("cpu");
    expect(ids(movePanelTo(base(), "cpu", "nope"))).toEqual(ids(base()));
  });

  it("resizes and restores defaults", () => {
    const wide = resizePanel(base(), "cpu", "full");
    expect(wide.panels[0].size).toBe("full");
    const restored = restoreDefaultPanels(removePanel(wide, "cpu"));
    expect(ids(restored)).toEqual(ids(base()));
    expect(restored.panels[0].size).toBe("half");
  });

  it("stores a copy of the shared range", () => {
    const range = { ...base().range, windowSec: 900 };
    const d = setDashboardRange(base(), range);
    range.windowSec = 60;
    expect(d.range.windowSec).toBe(900);
  });
});

describe("dashboard store reducers", () => {
  it("creates, opens, renames, and deletes dashboards", () => {
    let s = createDashboard(defaultDashboardStore(0), "  Demo HTTP ", "dash-1");
    expect(s.activeId).toBe("dash-1");
    expect(activeDashboard(s).name).toBe("Demo HTTP");
    expect(activeDashboard(s).panels).toEqual([]);
    s = renameDashboard(s, "dash-1", "Edge");
    expect(activeDashboard(s).name).toBe("Edge");
    expect(renameDashboard(s, "dash-1", "  ")).toBe(s);
    s = deleteDashboard(s, "dash-1");
    expect(s.activeId).toBe("overview");
    expect(s.dashboards.length).toBe(1);
  });

  it("replaces the last dashboard with a fresh Overview", () => {
    const s = deleteDashboard(defaultDashboardStore(0), "overview");
    expect(s.dashboards.length).toBe(1);
    expect(s.dashboards[0].panels.length).toBe(6);
  });

  it("only edits the active dashboard", () => {
    let s = createDashboard(defaultDashboardStore(0), "Second", "dash-2");
    s = updateActive(s, (d) => addPanel(d, draft(), "g"));
    s = setActiveDashboard(s, "overview");
    expect(activeDashboard(s).panels.length).toBe(6);
    expect(setActiveDashboard(s, "missing")).toBe(s);
  });

  it("suggests an unused dashboard name", () => {
    const s = createDashboard(defaultDashboardStore(0), "Dashboard 2", "d2");
    expect(suggestDashboardName(s)).toBe("Dashboard 3");
    expect(createDashboard(s, "dup", "d2")).toBe(s);
  });
});
