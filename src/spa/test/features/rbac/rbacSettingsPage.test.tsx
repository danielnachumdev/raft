import { afterEach, describe, expect, it } from "vitest";
import { Route, Routes } from "react-router-dom";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { RbacSettingsPage } from "../../../src/features/rbac/RbacSettingsPage.tsx";
import { RequirePermission } from "../../../src/features/rbac/RequirePermission.tsx";
import { ForbiddenPage } from "../../../src/features/rbac/ForbiddenPage.tsx";
import { renderUi } from "../../helpers/render.tsx";
import { jsonResponse } from "../../helpers/jsonFetch.ts";
import { installSpaFetch, spaPath } from "../../helpers/spaFetch.ts";
import { viewerSession } from "../../helpers/spaPayloads.ts";

let restore: (() => void) | undefined;

afterEach(() => {
  restore?.();
  restore = undefined;
});

describe("RbacSettingsPage", () => {
  it("lists roles, adds a viewer role, and switches to YAML", async () => {
    const user = userEvent.setup();
    restore = installSpaFetch().restore;
    renderUi(<RbacSettingsPage />, { route: "/settings/rbac" });
    expect(await screen.findByRole("heading", { name: "RBAC" })).toBeTruthy();
    expect(await screen.findByText("Built-in")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Add role" }));
    expect(await screen.findByText("Unsaved changes")).toBeTruthy();
    await user.click(screen.getByRole("tab", { name: "YAML" }));
    expect(await screen.findByDisplayValue(/version: 1/)).toBeTruthy();
  });

  it("shows a load error", async () => {
    restore = installSpaFetch((url) => {
      if (spaPath(url) === "/api/rbac") {
        return jsonResponse({ detail: "down" }, 500);
      }
      return null;
    }).restore;
    renderUi(<RbacSettingsPage />, { route: "/settings/rbac" });
    expect(await screen.findByText("Failed to load access settings.")).toBeTruthy();
  });
});

describe("RequirePermission", () => {
  it("renders children when bootstrap, or Forbidden when denied", async () => {
    restore = installSpaFetch((url) => {
      if (spaPath(url) === "/api/dashboard/session") {
        return jsonResponse(viewerSession([]));
      }
      return null;
    }).restore;
    renderUi(
      <Routes>
        <Route
          path="/settings"
          element={
            <RequirePermission permission="settings:read">
              <p>secret</p>
            </RequirePermission>
          }
        />
        <Route path="/forbidden" element={<ForbiddenPage />} />
      </Routes>,
      { route: "/settings" },
    );
    expect(await screen.findByText("Access denied")).toBeTruthy();
  });

  it("renders the forbidden page back-link", () => {
    renderUi(<ForbiddenPage />, { rbac: false });
    expect(screen.getByRole("link", { name: "Back to status" })).toBeTruthy();
  });
});
