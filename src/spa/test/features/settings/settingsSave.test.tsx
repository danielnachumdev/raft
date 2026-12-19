import { afterEach, describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SettingsPage } from "../../../src/features/settings/SettingsPage.tsx";
import { renderUi } from "../../helpers/render.tsx";
import { installSpaFetch } from "../../helpers/spaFetch.ts";

let restore: (() => void) | undefined;

afterEach(() => {
  restore?.();
  restore = undefined;
});

describe("Settings save", () => {
  it("saves a logging edit and hides the save bar", async () => {
    const user = userEvent.setup();
    restore = installSpaFetch().restore;
    renderUi(<SettingsPage />, { route: "/settings" });
    const dir = await screen.findByLabelText("Directory");
    await user.clear(dir);
    await user.type(dir, "/tmp/demo-logs");
    expect(await screen.findByText("Unsaved changes")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByLabelText("Directory");
    expect(screen.queryByText("Unsaved changes")).toBeNull();
  });
});
