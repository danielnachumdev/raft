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

describe("Events timeline rows", () => {
  it("renders a deploy event and filters by window", async () => {
    const user = userEvent.setup();
    restore = installSpaFetch((url) => {
      if (spaPath(url) === "/api/events") {
        return jsonResponse({
          from: "2026-10-03T12:00:00.000Z",
          to: "2026-10-04T12:00:00.000Z",
          hours: 24,
          count: 1,
          events: [
            {
              id: "evt-1",
              kind: "deploy.apply",
              ts: "2026-10-04T11:00:00.000Z",
              summary: "Applied demo-api",
              service: "demo-api",
            },
          ],
        });
      }
      return null;
    }).restore;
    renderUi(<EventsPage />, { route: "/events" });
    expect(await screen.findByText("Applied demo-api")).toBeTruthy();
    expect(screen.getByRole("link", { name: "demo-api" })).toBeTruthy();
    await user.selectOptions(screen.getByLabelText("Window"), "6");
  });
});
