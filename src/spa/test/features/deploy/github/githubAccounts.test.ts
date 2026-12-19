import { describe, expect, it } from "vitest";
import {
  accountCount,
  forceOauthInstructions,
  githubLoginHref,
  shouldAutoLoginGithub,
  usableAccounts,
  type GithubSession,
} from "../../../../src/features/deploy/github/index.ts";

function sessionWith(
  accounts: GithubSession["accounts"],
): GithubSession {
  return {
    authenticated: (accounts ?? []).some((a) => !a.expired),
    accounts,
    active_account_id: accounts?.[0]?.id ?? null,
  };
}

describe("accountCount", () => {
  it("counts connected rows including expired", () => {
    expect(accountCount(null)).toBe(0);
    expect(accountCount(
        sessionWith([
          {
            id: "1",
            login: "demo-alice",
            expires_at: 1,
            expired: true,
          },
          {
            id: "2",
            login: "demo-bob",
            expires_at: 9e12,
          },
        ]),
      )).toBe(2);
  });
});

describe("usableAccounts", () => {
  it("drops expired rows for the view-as dropdown", () => {
    const session = sessionWith([
      {
        id: "1",
        login: "demo-alice",
        expires_at: 1,
        expired: true,
      },
      {
        id: "2",
        login: "demo-bob",
        expires_at: 9e12,
      },
    ]);
    const usable = usableAccounts(session);
    expect(usable.map((a) => a.login)).toEqual(["demo-bob"]);
  });

  it("returns empty when session missing", () => {
    expect(usableAccounts(null)).toEqual([]);
  });
});

describe("githubLoginHref", () => {
  it("uses plain login for first connection", () => {
    expect(githubLoginHref()).toBe("/api/github/login");
  });

  it("uses add=1 so + can open the account-picker OAuth path", () => {
    expect(githubLoginHref({ add: true })).toBe("/api/github/login?add=1");
  });
});

describe("forceOauthInstructions", () => {
  it("detects add-service instructions query", () => {
    expect(forceOauthInstructions("?instructions=1")).toBe(true);
    expect(forceOauthInstructions("?setup=true")).toBe(true);
    expect(forceOauthInstructions("")).toBe(false);
    expect(forceOauthInstructions("?oauth_error=x")).toBe(false);
  });
});

describe("shouldAutoLoginGithub", () => {
  it("never auto-logins so delete sticks across refresh", () => {
    expect(shouldAutoLoginGithub({
        session: sessionWith([]),
        oauthError: null,
        needsSetup: false,
      })).toBe(false);
  });

  it("does not auto-login when accounts exist (including expired)", () => {
    expect(shouldAutoLoginGithub({
        session: sessionWith([
          {
            id: "1",
            login: "demo-user",
            expires_at: 1,
            expired: true,
          },
        ]),
        oauthError: null,
        needsSetup: false,
      })).toBe(false);
  });
});
