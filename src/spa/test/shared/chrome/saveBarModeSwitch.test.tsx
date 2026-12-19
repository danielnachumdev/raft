import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ModeSwitch } from "../../../src/shared/chrome/ModeSwitch.tsx";
import { SaveBar } from "../../../src/shared/chrome/SaveBar.tsx";
import { renderUi } from "../../helpers/render.tsx";

describe("SaveBar", () => {
  it("hides when closed and fires Discard / Save when open", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    const onDiscard = vi.fn();
    const { rerender } = renderUi(
      <SaveBar
        open={false}
        saveLabel="Save"
        saving={false}
        onSave={onSave}
        onDiscard={onDiscard}
      />,
      { rbac: false },
    );
    expect(screen.queryByRole("status")).toBeNull();

    rerender(
      <SaveBar
        open
        saveLabel="Save"
        saving={false}
        onSave={onSave}
        onDiscard={onDiscard}
      />,
    );
    expect(screen.getByText("Unsaved changes")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Discard" }));
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(onDiscard).toHaveBeenCalled();
    expect(onSave).toHaveBeenCalled();
  });
});

describe("ModeSwitch", () => {
  it("switches form and YAML tabs", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    renderUi(
      <ModeSwitch mode="form" idPrefix="settings" onChange={onChange} />,
      { rbac: false },
    );
    expect(screen.getByRole("tab", { name: "Form" }).getAttribute("aria-selected")).toBe(
      "true",
    );
    await user.click(screen.getByRole("tab", { name: "YAML" }));
    expect(onChange).toHaveBeenCalledWith("yaml");
  });
});
