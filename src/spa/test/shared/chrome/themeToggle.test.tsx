import { afterEach, describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ThemeToggle } from "../../../src/shared/chrome/ThemeToggle.tsx";
import { FlashValue } from "../../../src/shared/chrome/FlashValue.tsx";
import { TemporaryOverrideBanner } from "../../../src/shared/gitops/TemporaryOverrideBanner.tsx";
import { applyTheme } from "../../../src/shared/chrome/theme.ts";
import { renderUi } from "../../helpers/render.tsx";

afterEach(() => {
  localStorage.clear();
  applyTheme("light");
});

describe("ThemeToggle", () => {
  it("toggles dark mode from the switch", async () => {
    const user = userEvent.setup();
    applyTheme("light");
    renderUi(<ThemeToggle />, { rbac: false });
    const toggle = screen.getByRole("switch", { name: "Switch to dark mode" });
    expect(toggle.getAttribute("aria-checked")).toBe("false");
    await user.click(toggle);
    expect(
      screen.getByRole("switch", { name: "Switch to light mode" }).getAttribute(
        "aria-checked",
      ),
    ).toBe("true");
  });
});

describe("FlashValue and override banner", () => {
  it("renders wrapped values and the host-only save note", () => {
    renderUi(
      <>
        <FlashValue value={3}>3 services</FlashValue>
        <TemporaryOverrideBanner doc="settings.yaml" id="settings-temp-override" />
      </>,
      { rbac: false },
    );
    expect(screen.getByText("3 services")).toBeTruthy();
    expect(screen.getByText("Temporary changes")).toBeTruthy();
    expect(
      screen.getByText("Changes saved here apply on this host only."),
    ).toBeTruthy();
  });
});
