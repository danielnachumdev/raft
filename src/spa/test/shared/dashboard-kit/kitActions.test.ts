import { describe, expect, it } from "vitest";
import { defaultDashboard } from "../../../src/features/trends/dashboard/model/index.ts";
import type { DashboardStoreApi } from "../../../src/features/trends/dashboard/ui/useDashboardStore.ts";
import {
  kitGraphActions,
  noopDrag,
  pinSaveDraft,
} from "../../../src/shared/dashboard-kit/ui/kitActions.ts";

function fakeApi(): DashboardStoreApi & { edits: number; removedIds: string[] } {
  const dashboard = defaultDashboard(1);
  const api = {
    store: {
      version: 2 as const,
      activeId: dashboard.id,
      dashboards: [dashboard],
    },
    dashboard,
    edits: 0,
    removedIds: [] as string[],
    setStore: () => undefined,
    edit: (fn: (d: typeof dashboard) => typeof dashboard) => {
      api.edits += 1;
      api.dashboard = fn(api.dashboard);
    },
    remove: (id: string) => {
      api.removedIds.push(id);
    },
    removed: null,
    undoRemove: () => undefined,
    dismissUndo: () => undefined,
  };
  return api;
}

describe("kitGraphActions", () => {
  it("opens edit, resizes, and no-ops when not editable", () => {
    const api = fakeApi();
    const id = api.dashboard.panels[0]!.id;
    let editor: unknown = null;
    let expanded: string | null = null;
    const editable = kitGraphActions({
      api,
      editable: true,
      variables: undefined,
      setEditor: (t) => {
        editor = t;
      },
      setExpandedId: (next) => {
        expanded = next;
      },
    });
    editable.expand(id);
    expect(expanded).toBe(id);
    editable.edit(id);
    expect(editor).toMatchObject({ mode: "edit", id });
    editable.toggleSize(id);
    expect(api.edits).toBe(1);
    editable.duplicate(id);
    editable.move(id, 1);
    editable.remove(id);
    expect(api.removedIds).toEqual([id]);

    const locked = kitGraphActions({
      api,
      editable: false,
      variables: { service: "demo-api" },
      setEditor: () => {
        throw new Error("should not edit");
      },
      setExpandedId: () => undefined,
    });
    locked.edit(id);
    locked.toggleSize(id);
    locked.duplicate(id);
    locked.move(id, -1);
    locked.remove(id);
    expect(api.removedIds).toEqual([id]);
  });

  it("pins drafts and exposes a no-op drag surface", () => {
    const draft = {
      title: "${service} CPU",
      metricIds: ["cpu_percent" as const],
      viewMode: "per_group" as const,
      selected: null,
      size: "half" as const,
    };
    const pinned = pinSaveDraft(draft, { service: "demo-api" });
    expect(pinned.title).toBe("demo-api CPU");
    expect(pinned.selected).toEqual(["demo-api"]);
    expect(noopDrag.handleProps("g1").draggable).toBe(true);
    noopDrag.cellProps("g1").onDrop({} as never);
  });
});
