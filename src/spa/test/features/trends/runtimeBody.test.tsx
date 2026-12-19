import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { RuntimeTrendsBody } from "../../../src/features/trends/runtime/RuntimeTrendsBody.tsx";
import { TrendsRangeControls } from "../../../src/features/trends/TrendsRangeControls.tsx";
import { renderUi } from "../../helpers/render.tsx";
import { metricsBounds } from "../../fixtures.ts";
import { RESOURCE_METRICS } from "../../../src/features/trends/strategies/resourceMetrics.ts";
import type { TrendsRangeState } from "../../../src/features/trends/range/types.ts";

const cpu = RESOURCE_METRICS[0];

describe("RuntimeTrendsBody", () => {
  it("shows error and empty-range copy", () => {
    const { rerender } = renderUi(
      <RuntimeTrendsBody
        error="metrics down"
        busy={false}
        series={null}
        rows={[]}
        metric={cpu}
        windowSec={3600}
        events={[]}
      />,
      { rbac: false },
    );
    expect(screen.getByRole("alert").textContent).toContain("metrics down");
    rerender(
      <RuntimeTrendsBody
        error={null}
        busy={false}
        series={null}
        rows={[]}
        metric={cpu}
        windowSec={3600}
        events={[]}
      />,
    );
    expect(screen.getByText("No data for the selected time period.")).toBeTruthy();
  });
});

describe("TrendsRangeControls custom modes", () => {
  it("shows custom duration and absolute time fields", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const custom: TrendsRangeState = {
      mode: "custom",
      windowSec: 3600,
      customAmount: 2,
      customUnit: "hours",
      startLocal: "",
      endLocal: "",
    };
    const { rerender } = renderUi(
      <TrendsRangeControls
        range={custom}
        bounds={metricsBounds()}
        clampMessage={null}
        busy={false}
        onChange={onChange}
      />,
      { rbac: false },
    );
    expect(screen.getByLabelText("Custom duration")).toBeTruthy();
    await user.clear(screen.getByLabelText("Custom duration"));
    await user.type(screen.getByLabelText("Custom duration"), "3");
    expect(onChange).toHaveBeenCalled();

    rerender(
      <TrendsRangeControls
        range={{
          ...custom,
          mode: "absolute",
          startLocal: "2026-10-04T10:00",
          endLocal: "2026-10-04T12:00",
        }}
        bounds={metricsBounds()}
        clampMessage={null}
        busy={false}
        onChange={onChange}
      />,
    );
    expect(screen.getByLabelText("Range start")).toBeTruthy();
    expect(screen.getByLabelText("Range end")).toBeTruthy();
  });
});
