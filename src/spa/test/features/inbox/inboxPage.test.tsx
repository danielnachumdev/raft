import { afterEach, describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { InboxPage } from "../../../src/features/inbox/InboxPage.tsx";
import { InboxBell } from "../../../src/features/inbox/InboxBell.tsx";
import { renderUi } from "../../helpers/render.tsx";
import { jsonResponse } from "../../helpers/jsonFetch.ts";
import { installSpaFetch, spaPath } from "../../helpers/spaFetch.ts";
import { emptyInbox } from "../../helpers/spaPayloads.ts";

let restore: (() => void) | undefined;

afterEach(() => {
  restore?.();
  restore = undefined;
});

describe("InboxPage", () => {
  it("lists notices and marks them read", async () => {
    const user = userEvent.setup();
    restore = installSpaFetch().restore;
    renderUi(<InboxPage />, { route: "/inbox" });
    expect(await screen.findByText("Permit edge port 80")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Mark read" }));
    expect(await screen.findByRole("button", { name: "Mark unread" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(await screen.findByText("Inbox is clear")).toBeTruthy();
  });

  it("shows the empty state and a load error retry", async () => {
    const user = userEvent.setup();
    let fail = true;
    restore = installSpaFetch((url) => {
      if (spaPath(url) === "/api/inbox") {
        if (fail) return jsonResponse({ detail: "inbox down" }, 500);
        return jsonResponse(emptyInbox());
      }
      return null;
    }).restore;
    renderUi(<InboxPage />, { route: "/inbox" });
    expect(await screen.findByText("Failed to load inbox")).toBeTruthy();
    fail = false;
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("Inbox is clear")).toBeTruthy();
  });
});

describe("InboxBell", () => {
  it("shows the unread badge from the summary poll", async () => {
    restore = installSpaFetch().restore;
    renderUi(<InboxBell />);
    expect(await screen.findByLabelText("Inbox, 1 unread")).toBeTruthy();
    expect(screen.getByText("1")).toBeTruthy();
  });
});
