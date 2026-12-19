import { afterEach, describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "../../src/app/App.tsx";
import { renderUi } from "../helpers/render.tsx";
import { jsonResponse } from "../helpers/jsonFetch.ts";
import { installSpaFetch, spaPath } from "../helpers/spaFetch.ts";
import { viewerSession } from "../helpers/spaPayloads.ts";

let restore: (() => void) | undefined;

afterEach(() => {
  restore?.();
  restore = undefined;
});

describe("App shell", () => {
  it("renders primary nav, inbox badge, and status route", async () => {
    restore = installSpaFetch().restore;
    renderUi(<App />);
    expect(await screen.findByRole("heading", { name: "Stack status" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Raft home" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Status" })).toBeTruthy();
    expect(await screen.findByLabelText("Inbox, 1 unread")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Add service" })).toBeTruthy();
    expect(await screen.findByText("v0.0.0")).toBeTruthy();
  });

  it("opens the account menu and forbidden page for missing permissions", async () => {
    const user = userEvent.setup();
    restore = installSpaFetch((url) => {
      if (spaPath(url) === "/api/dashboard/session") {
        return jsonResponse(viewerSession(["status:read"]));
      }
      return null;
    }).restore;
    renderUi(<App />, { route: "/settings" });
    expect(await screen.findByRole("heading", { name: "Access denied" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Account" }));
    expect(await screen.findByText("demo-viewer")).toBeTruthy();
    expect(screen.getByRole("menuitem", { name: "Log out" })).toBeTruthy();
  });

  it("redirects unknown paths back to status", async () => {
    restore = installSpaFetch().restore;
    renderUi(<App />, { route: "/no-such-page" });
    expect(await screen.findByRole("heading", { name: "Stack status" })).toBeTruthy();
  });
});
