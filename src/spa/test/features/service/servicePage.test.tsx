import { afterEach, describe, expect, it } from "vitest";
import { Route, Routes } from "react-router-dom";
import { screen } from "@testing-library/react";
import { ServicePage } from "../../../src/features/service/ServicePage.tsx";
import { renderUi } from "../../helpers/render.tsx";
import { jsonResponse } from "../../helpers/jsonFetch.ts";
import { installSpaFetch, spaPath } from "../../helpers/spaFetch.ts";

let restore: (() => void) | undefined;

afterEach(() => {
  restore?.();
  restore = undefined;
});

function ServiceRoute() {
  return (
    <Routes>
      <Route path="/service/:service" element={<ServicePage />} />
    </Routes>
  );
}

describe("ServicePage", () => {
  it("renders a stopped demo service and snapshot logs", async () => {
    restore = installSpaFetch().restore;
    renderUi(<ServiceRoute />, { route: "/service/demo-api" });
    expect(await screen.findByRole("heading", { name: "demo-api" })).toBeTruthy();
    expect(await screen.findByText("demo-api ready")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Up" })).toBeTruthy();
  });

  it("shows not-found copy", async () => {
    restore = installSpaFetch((url) => {
      if (spaPath(url) === "/api/service/missing-app") {
        return jsonResponse({ detail: "missing" }, 404);
      }
      return null;
    }).restore;
    renderUi(<ServiceRoute />, { route: "/service/missing-app" });
    expect(
      await screen.findByText(
        "Service 'missing-app' was not found in the current status snapshot.",
      ),
    ).toBeTruthy();
    expect(screen.getByRole("link", { name: "Back to stack status" })).toBeTruthy();
  });
});
