import { afterEach, describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import { FirewallSettingsPage } from "../../../src/features/firewall/FirewallSettingsPage.tsx";
import { renderUi } from "../../helpers/render.tsx";
import { jsonResponse } from "../../helpers/jsonFetch.ts";
import { installSpaFetch, spaPath } from "../../helpers/spaFetch.ts";

let restore: (() => void) | undefined;

afterEach(() => {
  restore?.();
  restore = undefined;
});

describe("Firewall rule table", () => {
  it("renders an existing permit rule", async () => {
    restore = installSpaFetch((url) => {
      if (spaPath(url) === "/api/firewall") {
        return jsonResponse({
          version: 1,
          rules: [
            {
              id: "permit-https",
              cidr: "192.0.2.0/24",
              port: 443,
              protocol: "tcp",
              service: "demo-api",
              action: "permit",
            },
          ],
        });
      }
      return null;
    }).restore;
    renderUi(<FirewallSettingsPage />, { route: "/settings/edge-access" });
    expect(await screen.findByText("permit-https")).toBeTruthy();
    expect(screen.getByText("192.0.2.0/24")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Move up" })).toBeTruthy();
  });
});
