import { afterEach, describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import { DeployPage } from "../../../src/features/deploy/DeployPage.tsx";
import { renderUi } from "../../helpers/render.tsx";
import { jsonResponse } from "../../helpers/jsonFetch.ts";
import { installSpaFetch, spaPath } from "../../helpers/spaFetch.ts";

let restore: (() => void) | undefined;

afterEach(() => {
  restore?.();
  restore = undefined;
});

describe("Deploy OAuth setup", () => {
  it("shows setup instructions when OAuth is not configured", async () => {
    restore = installSpaFetch((url) => {
      if (spaPath(url) === "/api/github/session") {
        return jsonResponse({
          authenticated: false,
          accounts: [],
          oauth_configured: false,
        });
      }
      if (spaPath(url) === "/api/github/config") {
        return jsonResponse({
          oauth_configured: false,
          client_id_set: false,
          callback_url: "https://raft.example.com/api/github/callback",
          oauth_app_url: "https://github.com/settings/applications/new",
          docs_url: "https://docs.example.com/github",
          settings_path: "/settings",
        });
      }
      return null;
    }).restore;
    renderUi(<DeployPage />, { route: "/deploy" });
    expect(await screen.findByRole("heading", { name: "Set up GitHub OAuth" })).toBeTruthy();
  });
});
