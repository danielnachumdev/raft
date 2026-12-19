import { afterEach, describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import { AddServicePage } from "../../../src/features/deploy/AddServicePage.tsx";
import { DeployPage } from "../../../src/features/deploy/DeployPage.tsx";
import { renderUi } from "../../helpers/render.tsx";
import { jsonResponse } from "../../helpers/jsonFetch.ts";
import { installSpaFetch, spaPath } from "../../helpers/spaFetch.ts";

let restore: (() => void) | undefined;

afterEach(() => {
  restore?.();
  restore = undefined;
});

describe("Add service and deploy", () => {
  it("offers the GitHub source", () => {
    renderUi(<AddServicePage />, { route: "/add-service", rbac: false });
    expect(screen.getByRole("heading", { name: "Add a service" })).toBeTruthy();
    expect(screen.getByRole("link", { name: /Add from GitHub/ })).toBeTruthy();
  });

  it("shows GitHub login when no account is connected", async () => {
    restore = installSpaFetch().restore;
    renderUi(<DeployPage />, { route: "/deploy" });
    expect(await screen.findByRole("heading", { name: "Connect GitHub" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Continue to GitHub" })).toBeTruthy();
  });

  it("shows a session load failure", async () => {
    restore = installSpaFetch((url) => {
      if (spaPath(url) === "/api/github/session") {
        return jsonResponse({ detail: "down" }, 500);
      }
      return null;
    }).restore;
    renderUi(<DeployPage />, { route: "/deploy" });
    expect(await screen.findByText("Failed to load GitHub session.")).toBeTruthy();
  });
});
