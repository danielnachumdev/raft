import { afterEach, describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { FirewallSettingsPage } from "../../../src/features/firewall/FirewallSettingsPage.tsx";
import { renderUi } from "../../helpers/render.tsx";
import { jsonResponse } from "../../helpers/jsonFetch.ts";
import { installSpaFetch, spaPath } from "../../helpers/spaFetch.ts";

let restore: (() => void) | undefined;

afterEach(() => {
  restore?.();
  restore = undefined;
});

describe("FirewallSettingsPage", () => {
  it("shows the empty rules state and adds a draft rule", async () => {
    const user = userEvent.setup();
    restore = installSpaFetch().restore;
    renderUi(<FirewallSettingsPage />, { route: "/settings/edge-access" });
    expect(await screen.findByRole("heading", { name: "Firewall" })).toBeTruthy();
    expect(await screen.findByText("No firewall rules.")).toBeTruthy();
    await user.click(document.getElementById("firewall-add")!);
    expect(await screen.findByRole("dialog", { name: "Add rule" })).toBeTruthy();
    await user.type(screen.getByLabelText("Id"), "permit-https");
    await user.type(screen.getByLabelText("CIDR"), "192.0.2.0/24");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("permit-https")).toBeTruthy();
    expect(screen.getByText("Unsaved changes")).toBeTruthy();
  });

  it("shows a load error and retries", async () => {
    const user = userEvent.setup();
    let fail = true;
    restore = installSpaFetch((url) => {
      if (spaPath(url) === "/api/firewall" && fail) {
        return jsonResponse({ detail: "down" }, 500);
      }
      return null;
    }).restore;
    renderUi(<FirewallSettingsPage />, { route: "/settings/edge-access" });
    expect(await screen.findByText("Failed to load firewall")).toBeTruthy();
    fail = false;
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("No firewall rules.")).toBeTruthy();
  });
});
