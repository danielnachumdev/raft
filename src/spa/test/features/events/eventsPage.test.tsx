import { afterEach, describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { EventsPage } from "../../../src/features/events/EventsPage.tsx";
import { renderUi } from "../../helpers/render.tsx";
import { jsonResponse } from "../../helpers/jsonFetch.ts";
import { installSpaFetch, spaPath } from "../../helpers/spaFetch.ts";

let restore: (() => void) | undefined;

afterEach(() => {
  restore?.();
  restore = undefined;
});

describe("EventsPage", () => {
  it("shows the empty timeline and can refresh", async () => {
    const user = userEvent.setup();
    restore = installSpaFetch().restore;
    renderUi(<EventsPage />, { route: "/events" });
    expect(await screen.findByRole("heading", { name: "Events" })).toBeTruthy();
    expect(await screen.findByText("No events in this window.")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Refresh" }));
  });

  it("shows a load error", async () => {
    restore = installSpaFetch((url) => {
      if (spaPath(url).startsWith("/api/events")) {
        return jsonResponse({ detail: "down" }, 500);
      }
      return null;
    }).restore;
    renderUi(<EventsPage />, { route: "/events" });
    expect(await screen.findByText("Failed to load events")).toBeTruthy();
  });
});
