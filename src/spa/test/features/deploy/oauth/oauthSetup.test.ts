import { describe, expect, it } from "vitest";
import {
  forceOauthInstructions,
  needsOauthSetup,
  oauthErrorFromSearch,
  type GithubSession,
} from "../../../../src/features/deploy/github/index.ts";
import {
  DEFAULT_APPLICATION_NAME,
  buildOauthAppCreateUrl,
  defaultOauthOrigin,
  resolveOauthSetupHints,
} from "../../../../src/features/deploy/oauth/oauthSetupHints.ts";

describe("needsOauthSetup", () => {
  it("detects missing config from session", () => {
    const session: GithubSession = {
      authenticated: false,
      oauth_configured: false,
    };
    expect(needsOauthSetup(session, null)).toBe(true);
  });

  it("detects not-configured oauth_error text", () => {
    expect(needsOauthSetup(null, "GitHub OAuth is not configured.\nFix: …")).toBe(true);
  });

  it("skips when configured and no matching error", () => {
    const session: GithubSession = {
      authenticated: false,
      oauth_configured: true,
    };
    expect(needsOauthSetup(session, "state mismatch")).toBe(false);
  });
});

describe("forceOauthInstructions", () => {
  it("lets add-service re-show the checklist when configured", () => {
    expect(forceOauthInstructions("?instructions=1")).toBe(true);
  });
});

describe("oauthErrorFromSearch", () => {
  it("reads oauth_error query", () => {
    const msg = oauthErrorFromSearch(
      "?oauth_error=" + encodeURIComponent("GitHub OAuth is not configured."),
    );
    expect(msg || "").toMatch(/not configured/);
  });
});

describe("oauthSetupHints", () => {
  it("builds create URL with Rails-style query prefills", () => {
    const url = buildOauthAppCreateUrl({
      application_name: "raft serve",
      homepage_url: "http://127.0.0.1:8787/",
      description: "desc",
      callback_url: "http://127.0.0.1:8787/api/github/callback",
    });
    const parsed = new URL(url);
    expect(parsed.pathname).toBe("/settings/applications/new");
    expect(parsed.searchParams.get("oauth_application[name]")).toBe("raft serve");
    expect(parsed.searchParams.get("oauth_application[url]")).toBe("http://127.0.0.1:8787/");
    expect(parsed.searchParams.get("oauth_application[callback_url]")).toBe("http://127.0.0.1:8787/api/github/callback");
  });

  it("resolves concrete checklist values from config", () => {
    const hints = resolveOauthSetupHints(
      {
        oauth_configured: false,
        client_id_set: false,
        callback_url: "https://ops.example.com/api/github/callback",
        homepage_url: "https://ops.example.com/",
        application_name: DEFAULT_APPLICATION_NAME,
        description: "Public raft dashboard — temporary GitHub login.",
        oauth_app_url: "https://github.com/settings/applications/new?x=1",
        docs_url: "https://docs.github.com/en/apps/oauth-apps",
        settings_path: "/tmp/settings.yaml",
        enable_device_flow: false,
        expire_user_access_tokens: false,
      },
      null,
    );
    expect(hints.application_name).toBe(DEFAULT_APPLICATION_NAME);
    expect(hints.homepage_url).toBe("https://ops.example.com/");
    expect(hints.callback_url).toBe("https://ops.example.com/api/github/callback");
    expect(hints.enable_device_flow).toBe(false);
    expect(hints.expire_user_access_tokens).toBe(false);
    expect(hints.oauth_app_url).toMatch(/applications\/new/);
  });

  it("falls back to localhost origin when window is loopback", () => {
    expect(defaultOauthOrigin(8787)).toBe("http://127.0.0.1:8787");
  });
});
