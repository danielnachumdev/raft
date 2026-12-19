import { afterEach, describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ToastHost } from "../../../src/shared/chrome/ToastHost.tsx";
import { toast } from "../../../src/shared/chrome/toast/index.ts";
import { renderUi } from "../../helpers/render.tsx";

afterEach(() => {
  toast.clear();
});

describe("ToastHost", () => {
  it("shows a toast, follows an in-app link, and dismisses", async () => {
    const user = userEvent.setup();
    renderUi(<ToastHost />);
    toast.good("Saved demo settings");
    expect(await screen.findByText("Saved demo settings")).toBeTruthy();

    toast.show({
      message: "Open inbox",
      href: "/inbox",
      linkLabel: "View inbox",
    });
    expect(await screen.findByRole("link", { name: "View inbox" })).toBeTruthy();

    toast.show({
      message: "External docs",
      actions: [
        {
          href: "https://docs.example.com/raft",
          label: "Docs",
          external: true,
        },
      ],
    });
    const external = await screen.findByRole("link", { name: "Docs" });
    expect(external.getAttribute("href")).toBe("https://docs.example.com/raft");

    await user.click(
      screen.getAllByRole("button", { name: "Dismiss notification" })[0],
    );
  });
});
