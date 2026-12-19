import { afterEach, describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import { AlertsSettingsPage } from "../../../src/features/alerts/AlertsSettingsPage.tsx";
import { renderUi } from "../../helpers/render.tsx";
import { jsonResponse } from "../../helpers/jsonFetch.ts";
import { installSpaFetch, spaPath } from "../../helpers/spaFetch.ts";

let restore: (() => void) | undefined;

afterEach(() => {
  restore?.();
  restore = undefined;
});

describe("AlertsSettingsPage", () => {
  it("shows the empty rules state", async () => {
    restore = installSpaFetch().restore;
    renderUi(<AlertsSettingsPage />, { route: "/settings/alerts" });
    expect(await screen.findByRole("heading", { name: "Alerts" })).toBeTruthy();
    expect(await screen.findByText("No alert rules yet.")).toBeTruthy();
    expect(
      screen.getByText(/Rules still evaluate without channels/),
    ).toBeTruthy();
  });

  it("shows a load error", async () => {
    restore = installSpaFetch((url) => {
      if (spaPath(url) === "/api/alerts/rules") {
        return jsonResponse({ detail: "down" }, 500);
      }
      return null;
    }).restore;
    renderUi(<AlertsSettingsPage />, { route: "/settings/alerts" });
    expect(await screen.findByText(/Failed to load/)).toBeTruthy();
  });
});
