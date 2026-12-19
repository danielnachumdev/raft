import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ConfirmPopup } from "../../../src/shared/chrome/ConfirmPopup.tsx";
import { Modal } from "../../../src/shared/chrome/Modal.tsx";
import { renderUi } from "../../helpers/render.tsx";

describe("Modal", () => {
  it("stays closed until open, then dismisses on Escape and Close", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const { rerender } = renderUi(
      <Modal open={false} onClose={onClose} title="Demo dialog">
        body
      </Modal>,
      { rbac: false },
    );
    expect(screen.queryByRole("dialog")).toBeNull();

    rerender(
      <Modal open onClose={onClose} title="Demo dialog" footer={<span>ok</span>}>
        Dialog body
      </Modal>,
    );
    expect(screen.getByRole("dialog", { name: "Demo dialog" })).toBeTruthy();
    expect(screen.getByText("Dialog body")).toBeTruthy();
    expect(screen.getByText("ok")).toBeTruthy();

    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalled();
    onClose.mockClear();
    await user.click(screen.getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalled();
  });

  it("ignores overlay clicks when closeOnOverlay is false", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    renderUi(
      <Modal
        open
        onClose={onClose}
        title="Locked"
        closeOnOverlay={false}
        size="wide"
      >
        content
      </Modal>,
      { rbac: false },
    );
    await user.click(document.querySelector(".modal-overlay")!);
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe("ConfirmPopup", () => {
  it("cancels and confirms, including async confirm", async () => {
    const user = userEvent.setup();
    const onCancel = vi.fn();
    const onConfirm = vi.fn(async () => {
      await Promise.resolve();
    });
    renderUi(
      <ConfirmPopup
        open
        title="Stop demo-api?"
        message="The container will stop."
        danger
        onConfirm={onConfirm}
        onCancel={onCancel}
      />,
      { rbac: false },
    );
    expect(screen.getByText("The container will stop.")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onCancel).toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Confirm" }));
    expect(onConfirm).toHaveBeenCalled();
  });
});
