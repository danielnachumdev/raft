import { afterEach, describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Dashboard } from "../../src/app/Dashboard.tsx";
import { renderUi } from "../helpers/render.tsx";
import { jsonResponse } from "../helpers/jsonFetch.ts";
import { installSpaFetch, spaPath } from "../helpers/spaFetch.ts";
import { demoStatus } from "../helpers/spaPayloads.ts";

let restore: (() => void) | undefined;

afterEach(() => {
  restore?.();
  restore = undefined;
});

describe("Dashboard", () => {
  it("paints apps and control-plane rows after status loads", async () => {
    restore = installSpaFetch().restore;
    renderUi(<Dashboard />);
    expect(await screen.findByRole("heading", { name: "Stack status" })).toBeTruthy();
    expect(await screen.findByText("demo-api")).toBeTruthy();
    expect(screen.getByText("raft-demo")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Refresh status" })).toBeTruthy();
  });

  it("shows the empty apps CTA and registry issues", async () => {
    restore = installSpaFetch((url) => {
      if (spaPath(url) === "/api/status") {
        return jsonResponse(
          demoStatus({
            apps: [],
            registry_issues: [{ file: "demo.yaml", error: "invalid" }],
          }),
        );
      }
      return null;
    }).restore;
    renderUi(<Dashboard />);
    expect(await screen.findByText("No apps applied yet.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Add your first service" })).toBeTruthy();
    expect(screen.getByText("1 app could not be loaded")).toBeTruthy();
  });

  it("retries after a status failure", async () => {
    const user = userEvent.setup();
    let fail = true;
    restore = installSpaFetch((url) => {
      if (spaPath(url) === "/api/status" && fail) {
        return jsonResponse({ detail: "nope" }, 500);
      }
      return null;
    }).restore;
    renderUi(<Dashboard />);
    expect(
      await screen.findByText("Failed to load status. Refresh and try again."),
    ).toBeTruthy();
    fail = false;
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("demo-api")).toBeTruthy();
  });
});
