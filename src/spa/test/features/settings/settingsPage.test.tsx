import { afterEach, describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SettingsPage } from "../../../src/features/settings/SettingsPage.tsx";
import { renderUi } from "../../helpers/render.tsx";
import { jsonResponse } from "../../helpers/jsonFetch.ts";
import { installSpaFetch, spaPath } from "../../helpers/spaFetch.ts";

let restore: (() => void) | undefined;

afterEach(() => {
  restore?.();
  restore = undefined;
});

describe("SettingsPage", () => {
  it("loads the form, edits logging, and switches to YAML", async () => {
    const user = userEvent.setup();
    restore = installSpaFetch().restore;
    renderUi(<SettingsPage />, { route: "/settings" });
    expect(await screen.findByRole("heading", { name: "General" })).toBeTruthy();
    const dir = await screen.findByLabelText("Directory");
    expect((dir as HTMLInputElement).value).toBe("/var/log/raft");
    await user.clear(dir);
    await user.type(dir, "/tmp/demo-logs");
    expect(await screen.findByText("Unsaved changes")).toBeTruthy();
    await user.click(screen.getByRole("tab", { name: "YAML" }));
    expect(await screen.findByDisplayValue(/dir: \/var\/log\/raft/)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Discard" }));
  });

  it("shows a load error and retries", async () => {
    const user = userEvent.setup();
    let fail = true;
    restore = installSpaFetch((url) => {
      if (spaPath(url) === "/api/settings" && fail) {
        return jsonResponse({ detail: "down" }, 500);
      }
      return null;
    }).restore;
    renderUi(<SettingsPage />, { route: "/settings" });
    expect(await screen.findByText("Failed to load settings")).toBeTruthy();
    fail = false;
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByLabelText("Directory")).toBeTruthy();
  });
});
