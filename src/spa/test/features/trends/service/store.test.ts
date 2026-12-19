import { describe, expect, it } from "vitest";
import { defaultRangeState } from "../../../../src/features/trends/range/index.ts";
import {
  blankServiceDraft,
  defaultServiceLayout,
  defaultServicePanels,
  emptyServiceTrendsStore,
  layoutForService,
  loadServiceTrendsStore,
  parseServiceTrendsStore,
  pinDraftToService,
  pinLayoutToService,
  putServiceLayout,
  saveServiceTrendsStore,
  SERVICE_TRENDS_STORAGE_KEY,
} from "../../../../src/features/trends/service/model/index.ts";
import { installMemoryStorage } from "../memoryStorage.ts";

describe("default service Trends layout", () => {
  it("ships six half-width graphs pinned to the service", () => {
    const panels = defaultServicePanels("demo-api");
    expect(panels.map((p) => p.metricIds)).toEqual([
        ["cpu_percent"],
        ["memory_used_percent"],
        ["rps"],
        ["duration_p95_ms"],
        ["status_4xx", "status_5xx"],
        ["network_rx_bytes", "network_tx_bytes"],
      ]);
    expect(panels.every((p) => p.size === "half")).toBeTruthy();
    expect(panels.every((p) => p.viewMode === "per_service")).toBeTruthy();
    expect(panels.every((p) => p.selected?.length === 1 && p.selected[0] === "demo-api")).toBeTruthy();
    expect(new Set(panels.map((p) => p.id)).size).toBe(panels.length);
  });

  it("returns fresh copies (no shared mutable state)", () => {
    const a = defaultServicePanels("demo-api");
    a[0].metricIds.push("pids");
    a[0].selected!.push("other");
    expect(defaultServicePanels("demo-api")[0].metricIds).toEqual(["cpu_percent"]);
    expect(defaultServicePanels("demo-api")[0].selected).toEqual(["demo-api"]);
  });

  it("defaults the range to the 1h preset", () => {
    expect(defaultServiceLayout("demo-api").range).toEqual(defaultRangeState());
  });

  it("blank add draft is already pinned", () => {
    const draft = blankServiceDraft("demo-web");
    expect(draft.selected).toEqual(["demo-web"]);
    expect(draft.viewMode).toBe("per_service");
  });
});

describe("service Trends store parse / persist", () => {
  it("round-trips through localStorage", () => {
    installMemoryStorage();
    const layout = defaultServiceLayout("demo-api", 1_700_000_000_000);
    const store = putServiceLayout(emptyServiceTrendsStore(), "demo-api", layout);
    saveServiceTrendsStore(store);
    expect(loadServiceTrendsStore()).toEqual(store);
    expect(localStorage.getItem(SERVICE_TRENDS_STORAGE_KEY)).toBeTruthy();
  });

  it("rejects corrupt or foreign payloads", () => {
    expect(parseServiceTrendsStore(null)).toBe(null);
    expect(parseServiceTrendsStore("nope")).toBe(null);
    expect(parseServiceTrendsStore({ version: 2, services: {} })).toBe(null);
    expect(parseServiceTrendsStore({ version: 1 })).toBe(null);
  });

  it("drops invalid layouts and keeps valid ones", () => {
    const good = defaultServiceLayout("demo-api", 1);
    const got = parseServiceTrendsStore({
      version: 1,
      services: {
        "demo-api": good,
        "": good,
        bad: { updatedAt: "x" },
        "demo-web": {
          ...good,
          panels: [good.panels[0], good.panels[0], { id: "bad", size: "huge" }],
        },
      },
    })!;
    expect(Object.keys(got.services).sort()).toEqual(["demo-api", "demo-web"]);
    expect(got.services["demo-web"].panels.map((p) => p.id)).toEqual([good.panels[0].id]);
  });

  it("layoutForService returns defaults when unsaved", () => {
    const store = emptyServiceTrendsStore();
    const layout = layoutForService(store, "demo-api", 1_700_000_000_000);
    expect(layout.panels.length).toBe(6);
    expect(layout.panels[0].selected).toEqual(["demo-api"]);
  });

  it("layoutForService returns a copy of a saved layout", () => {
    const saved = defaultServiceLayout("demo-api", 1);
    saved.panels[0].title = "Custom CPU";
    const store = putServiceLayout(emptyServiceTrendsStore(), "demo-api", saved);
    const got = layoutForService(store, "demo-api");
    got.panels[0].title = "mutated";
    expect(store.services["demo-api"].panels[0].title).toBe("Custom CPU");
  });

  it("falls back to empty store on corrupt localStorage", () => {
    const memory = installMemoryStorage();
    memory.set(SERVICE_TRENDS_STORAGE_KEY, "{not-json");
    expect(loadServiceTrendsStore()).toEqual(emptyServiceTrendsStore());
  });
});

describe("pin to service", () => {
  it("forces per_service and a single selected id", () => {
    const pinned = pinDraftToService(
      {
        title: "CPU",
        metricIds: ["cpu_percent"],
        viewMode: "avg_all",
        selected: null,
        size: "full",
      },
      "demo-api",
    );
    expect(pinned.viewMode).toBe("per_service");
    expect(pinned.selected).toEqual(["demo-api"]);
  });

  it("re-pins every panel on a layout", () => {
    const layout = defaultServiceLayout("old-name", 1);
    layout.panels[0].selected = ["other"];
    layout.panels[0].viewMode = "avg_group";
    const pinned = pinLayoutToService(layout, "demo-api");
    expect(pinned.panels.every(
        (p) => p.viewMode === "per_service" && p.selected?.[0] === "demo-api",
      )).toBeTruthy();
  });
});
