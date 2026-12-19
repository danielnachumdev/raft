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

describe("Notification channels", () => {
  it("lists a webhook channel and opens delete confirm", async () => {
    const user = userEvent.setup();
    restore = installSpaFetch((url) => {
      if (spaPath(url) === "/api/notifications/channels") {
        return jsonResponse({
          enabled: true,
          channels: [
            {
              id: "ops-hook",
              type: "webhook",
              enabled: true,
              settings: { url: "https://hooks.example.com/demo" },
            },
          ],
        });
      }
      return null;
    }).restore;
    renderUi(<NotificationsSettingsPage />, { route: "/settings/notifications" });
    expect(await screen.findByText("ops-hook")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Delete" }));
    expect(await screen.findByRole("dialog", { name: "Delete channel" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
  });
});
