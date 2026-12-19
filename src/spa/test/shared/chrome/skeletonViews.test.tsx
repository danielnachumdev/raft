import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import {
  ChartFrameSkeleton,
  ItemPanelSkeleton,
  SettingsFormSkeleton,
  SkeletonRoot,
  StackStatusSkeleton,
} from "../../../src/shared/chrome/skeleton/index.ts";
import { renderUi } from "../../helpers/render.tsx";

describe("skeleton views", () => {
  it("exposes labelled busy skeletons for known layouts", () => {
    renderUi(
      <>
        <SkeletonRoot label="Loading demo…" id="demo-skel">
          <span>bone</span>
        </SkeletonRoot>
        <StackStatusSkeleton label="Loading status…" id="status-loading" />
        <SettingsFormSkeleton label="Loading settings…" id="settings-loading" />
        <ItemPanelSkeleton label="Loading inbox…" id="inbox-loading" />
        <ChartFrameSkeleton label="Loading trends…" id="trends-deferred" />
      </>,
      { rbac: false },
    );
    expect(screen.getByText("Loading demo…")).toBeTruthy();
    expect(screen.getByText("Loading status…")).toBeTruthy();
    expect(screen.getByText("Loading settings…")).toBeTruthy();
    expect(screen.getByText("Loading inbox…")).toBeTruthy();
    expect(screen.getByText("Loading trends…")).toBeTruthy();
  });
});
