import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TrendsBody } from "../../../src/features/trends/panel/TrendsBody.tsx";
import { TrendsRangeControls } from "../../../src/features/trends/TrendsRangeControls.tsx";
import { IdFilter } from "../../../src/features/trends/panel/IdFilter.tsx";
import { MetricFilter } from "../../../src/features/trends/panel/MetricFilter.tsx";
import { DashboardEmpty } from "../../../src/features/trends/dashboard/ui/DashboardEmpty.tsx";
import { ChartLoadingOverlay } from "../../../src/features/trends/chart/ChartLoadingOverlay.tsx";
import { UndoBar } from "../../../src/features/trends/dashboard/ui/UndoBar.tsx";
import { MenuButton } from "../../../src/features/trends/dashboard/ui/MenuButton.tsx";
import { renderUi } from "../../helpers/render.tsx";
import { metricsBounds } from "../../fixtures.ts";
import type { TrendsRangeState } from "../../../src/features/trends/range/types.ts";

const range: TrendsRangeState = {
  mode: "preset",
  windowSec: 3600,
  customAmount: 1,
  customUnit: "hours",
  startLocal: "",
  endLocal: "",
};

describe("Trends chrome", () => {
  it("covers TrendsBody empty and error copy", () => {
    const { rerender } = renderUi(
      <TrendsBody
        error="metrics down"
        series={[]}
        visible={[]}
        metrics={[]}
        windowSec={3600}
        viewMode="per_service"
        groupMode={false}
        events={[]}
      />,
      { rbac: false },
    );
    expect(screen.getByRole("alert").textContent).toContain("metrics down");
    rerender(
      <TrendsBody
        error={null}
        series={[]}
        visible={[]}
        metrics={[]}
        windowSec={3600}
        viewMode="per_service"
        groupMode={false}
        events={[]}
      />,
    );
    expect(screen.getByText("Select at least one metric to plot.")).toBeTruthy();
  });

  it("changes the range preset and filters ids", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const onToggle = vi.fn();
    renderUi(
      <>
        <TrendsRangeControls
          range={range}
          bounds={metricsBounds()}
          clampMessage="Clamped to retention"
          busy={false}
          onChange={onChange}
        />
        <IdFilter
          title="Services"
          searchLabel="Search services"
          searchPlaceholder="Filter services"
          emptyLabel="No services"
          items={[{ id: "demo-api", label: "demo-api" }]}
          activeIds={["demo-api"]}
          showingAll
          busy={false}
          onToggle={onToggle}
          onShowAll={() => undefined}
          onClearAll={() => undefined}
        />
        <MetricFilter
          activeIds={["cpu_percent"]}
          busy={false}
          onToggle={() => undefined}
          onClearAll={() => undefined}
        />
      </>,
      { rbac: false },
    );
    expect(screen.getByText("Clamped to retention")).toBeTruthy();
    await user.selectOptions(screen.getByLabelText("Time range"), "21600");
    expect(onChange).toHaveBeenCalled();
    await user.click(screen.getByLabelText("demo-api"));
    expect(onToggle).toHaveBeenCalledWith("demo-api");
    expect(screen.getByRole("group", { name: "Metrics" })).toBeTruthy();
  });

  it("renders empty dashboard, overlay, undo, and menu actions", async () => {
    const user = userEvent.setup();
    const onAdd = vi.fn();
    const onSelect = vi.fn();
    renderUi(
      <>
        <DashboardEmpty onAdd={onAdd} onRestoreDefaults={() => undefined} />
        <ChartLoadingOverlay busy hasData={false} />
        <UndoBar
          removed={{
            panel: {
              id: "g1",
              title: "CPU",
              metricIds: ["cpu_percent"],
              viewMode: "per_service",
              selected: null,
              size: "half",
            },
            index: 0,
          }}
          onUndo={() => undefined}
          onDismiss={() => undefined}
        />
        <MenuButton
          label="Graph actions"
          items={[{ id: "edit", label: "Edit", onSelect }]}
        />
      </>,
      { rbac: false },
    );
    await user.click(screen.getByRole("button", { name: "+ Add graph" }));
    expect(onAdd).toHaveBeenCalled();
    expect(screen.getByText("Loading chart")).toBeTruthy();
    expect(screen.getByText("CPU")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Graph actions" }));
    await user.click(screen.getByRole("menuitem", { name: "Edit" }));
    expect(onSelect).toHaveBeenCalled();
  });
});
