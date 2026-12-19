import { describe, expect, it } from "vitest";
import {
  alertsListSkeletonPlan,
  chartFrameSkeletonPlan,
  chartPlotSkeletonPlan,
  DEFAULT_CHART_FRAME_HEIGHT,
  DEFAULT_ITEM_LIST_ROWS,
  DEFAULT_STAT_TILE_COUNT,
  DEFAULT_STATUS_TABLE_ROWS,
  FIREWALL_TABLE_BONE_WIDTHS,
  FIREWALL_TABLE_SKELETON_COLUMNS,
  HTTP_REQUESTS_TABLE_BONE_WIDTHS,
  HTTP_REQUESTS_TABLE_SKELETON_COLUMNS,
  itemListSkeletonPlan,
  stackStatusSkeletonPlan,
  STATUS_TABLE_BONE_WIDTHS,
  STATUS_TABLE_SKELETON_COLUMNS,
  statusTableSkeletonPlan,
  statTilesSkeletonPlan,
} from "../../../src/shared/chrome/skeleton/buildersConfig.ts";

describe("statusTableSkeletonPlan", () => {
  it("defaults to status columns and row count", () => {
    const plan = statusTableSkeletonPlan();
    expect(plan.columns).toEqual([...STATUS_TABLE_SKELETON_COLUMNS]);
    expect(plan.rows).toBe(DEFAULT_STATUS_TABLE_ROWS);
    expect(plan.boneWidths.length).toBe(plan.columns.length);
    expect(plan.boneWidths).toEqual([...STATUS_TABLE_BONE_WIDTHS]);
  });

  it("honors a custom row count", () => {
    expect(statusTableSkeletonPlan({ rows: 2 }).rows).toBe(2);
  });

  it("accepts firewall / HTTP column overrides", () => {
    const fw = statusTableSkeletonPlan({
      columns: FIREWALL_TABLE_SKELETON_COLUMNS,
      boneWidths: FIREWALL_TABLE_BONE_WIDTHS,
    });
    expect(fw.columns.length).toBe(FIREWALL_TABLE_SKELETON_COLUMNS.length);
    expect(fw.boneWidths).toEqual([...FIREWALL_TABLE_BONE_WIDTHS]);

    const http = statusTableSkeletonPlan({
      columns: HTTP_REQUESTS_TABLE_SKELETON_COLUMNS,
      boneWidths: HTTP_REQUESTS_TABLE_BONE_WIDTHS,
    });
    expect(http.columns.length).toBe(HTTP_REQUESTS_TABLE_SKELETON_COLUMNS.length);
  });
});

describe("statTilesSkeletonPlan", () => {
  it("defaults to four health tiles", () => {
    expect(statTilesSkeletonPlan().count).toBe(DEFAULT_STAT_TILE_COUNT);
    expect(statTilesSkeletonPlan({ count: 6 }).count).toBe(6);
  });
});

describe("itemListSkeletonPlan / alertsListSkeletonPlan", () => {
  it("share the default item-list row count", () => {
    expect(itemListSkeletonPlan().rows).toBe(DEFAULT_ITEM_LIST_ROWS);
    expect(alertsListSkeletonPlan().rows).toBe(DEFAULT_ITEM_LIST_ROWS);
    expect(alertsListSkeletonPlan({ rows: 3 }).rows).toBe(3);
  });
});

describe("chartFrameSkeletonPlan / chartPlotSkeletonPlan", () => {
  it("defaults chart frame and plot heights", () => {
    expect(chartFrameSkeletonPlan().height).toBe(DEFAULT_CHART_FRAME_HEIGHT);
    expect(chartFrameSkeletonPlan({ height: "10rem" }).height).toBe("10rem");
    expect(chartPlotSkeletonPlan().height).toBe(DEFAULT_CHART_FRAME_HEIGHT);
    expect(chartPlotSkeletonPlan({ height: "14rem" }).height).toBe("14rem");
  });
});

describe("stackStatusSkeletonPlan", () => {
  it("composes tiles + apps + control-plane row counts", () => {
    const plan = stackStatusSkeletonPlan();
    expect(plan.tiles.count).toBe(DEFAULT_STAT_TILE_COUNT);
    expect(plan.appsRows).toBe(4);
    expect(plan.controlPlaneRows).toBe(3);

    const custom = stackStatusSkeletonPlan({
      tiles: 2,
      appsRows: 1,
      controlPlaneRows: 8,
    });
    expect(custom.tiles.count).toBe(2);
    expect(custom.appsRows).toBe(1);
    expect(custom.controlPlaneRows).toBe(8);
  });
});
