import { afterEach, describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Dashboard } from "../../src/app/Dashboard.tsx";
import { TrendsDashboard } from "../../src/features/trends/dashboard/ui/TrendsDashboard.tsx";
import { renderUi } from "../helpers/render.tsx";
import { installSpaFetch } from "../helpers/spaFetch.ts";

let restore: (() => void) | undefined;

afterEach(() => {
  restore?.();
  restore = undefined;
});

describe("Dashboard trends embed", () => {
  it("mounts the Trends kit after status paints", async () => {
    restore = installSpaFetch().restore;
    renderUi(<Dashboard />);
    expect(await screen.findByText("demo-api")).toBeTruthy();
    expect(await screen.findByRole("heading", { name: /Trends/ })).toBeTruthy();
  });
});

describe("TrendsDashboard", () => {
  it("renders overview chrome and can open Add graph", async () => {
    const user = userEvent.setup();
    restore = installSpaFetch().restore;
    renderUi(<TrendsDashboard />);
    expect(await screen.findByRole("heading", { name: /Trends/ })).toBeTruthy();
    expect(screen.getByRole("toolbar", { name: "Dashboard controls" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "+ Add graph" }));
    expect(await screen.findByRole("dialog")).toBeTruthy();
  });
});
