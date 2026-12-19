import { afterEach, describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NotificationsSettingsPage } from "../../../src/features/notifications/NotificationsSettingsPage.tsx";
import { renderUi } from "../../helpers/render.tsx";
import { jsonResponse } from "../../helpers/jsonFetch.ts";
import { installSpaFetch, spaPath } from "../../helpers/spaFetch.ts";

let restore: (() => void) | undefined;

afterEach(() => {
  restore?.();
  restore = undefined;
});

describe("NotificationsSettingsPage", () => {
  it("shows the empty channel list, delivery matrix, and add dialog", async () => {
    const user = userEvent.setup();
    restore = installSpaFetch().restore;
    renderUi(<NotificationsSettingsPage />, { route: "/settings/notifications" });
    expect(await screen.findByRole("heading", { name: "Notifications" })).toBeTruthy();
    expect(
      await screen.findByText("No notification channels configured."),
    ).toBeTruthy();
    expect(
      await screen.findByText("This browser does not support Web Push."),
    ).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Add channel" }));
    expect(await screen.findByRole("dialog", { name: "Add channel" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
  });

  it("shows a load error", async () => {
    restore = installSpaFetch((url) => {
      if (spaPath(url) === "/api/notifications/strategies") {
        return jsonResponse({ detail: "down" }, 500);
      }
      return null;
    }).restore;
    renderUi(<NotificationsSettingsPage />, { route: "/settings/notifications" });
    expect(await screen.findByText("Failed to load notifications")).toBeTruthy();
  });
});
