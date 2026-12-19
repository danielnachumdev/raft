import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "../../../src/shared/chrome/StateViews.tsx";
import { LiveIndicator } from "../../../src/shared/chrome/LiveIndicator.tsx";
import { StatTile, StatTiles } from "../../../src/shared/chrome/StatTile.tsx";
import { renderUi } from "../../helpers/render.tsx";

describe("StateViews", () => {
  it("shows loading, empty, and retryable error copy", async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    renderUi(
      <>
        <LoadingState label="Loading demo…" id="demo-loading" />
        <EmptyState title="Nothing here" action={<button type="button">Add</button>}>
          Guidance
        </EmptyState>
        <ErrorState message="Boom" onRetry={onRetry} />
      </>,
      { rbac: false },
    );
    expect(screen.getByRole("status").textContent).toContain("Loading demo…");
    expect(screen.getByText("Nothing here")).toBeTruthy();
    expect(screen.getByText("Guidance")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(onRetry).toHaveBeenCalled();
  });
});

describe("LiveIndicator and StatTiles", () => {
  it("renders status captions and tile hints", () => {
    renderUi(
      <>
        <LiveIndicator isLive status="connecting" />
        <LiveIndicator isLive={false} />
        <StatTiles label="Demo tiles">
          <StatTile label="CPU" value="12%" tone="ok" hint="idle" />
          <StatTile label="Mem" value="—" />
        </StatTiles>
      </>,
      { rbac: false },
    );
    expect(screen.getByText("Connecting")).toBeTruthy();
    expect(screen.getByText("Paused")).toBeTruthy();
    expect(screen.getByLabelText("Demo tiles")).toBeTruthy();
    expect(screen.getByText("12%")).toBeTruthy();
    expect(screen.getByText("idle")).toBeTruthy();
  });
});
