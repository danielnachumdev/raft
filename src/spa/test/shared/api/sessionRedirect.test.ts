import { afterEach, describe, expect, it } from "vitest";
import {
  DASHBOARD_UNAUTHENTICATED,
  authCodeFromBody,
  loginPathFromBody,
  redirectIfAuthChallenge,
  redirectIfDashboardUnauth,
  resetSessionRedirectForTests,
  setSessionRedirectAssignForTests,
} from "../../../src/shared/api/sessionRedirect.ts";

afterEach(() => {
  resetSessionRedirectForTests();
  setSessionRedirectAssignForTests(() => {
    /* noop restore between tests */
  });
});

describe("authCodeFromBody", () => {
  it("reads a trimmed code", () => {
    expect(authCodeFromBody({ code: DASHBOARD_UNAUTHENTICATED })).toBe(DASHBOARD_UNAUTHENTICATED);
    expect(authCodeFromBody({ code: "  x  " })).toBe("x");
    expect(authCodeFromBody({ detail: "authentication required" })).toBe(null);
    expect(authCodeFromBody(null)).toBe(null);
  });
});

describe("loginPathFromBody", () => {
  it("defaults to /login", () => {
    expect(loginPathFromBody(null)).toBe("/login");
    expect(loginPathFromBody({})).toBe("/login");
    expect(loginPathFromBody({ login: {} })).toBe("/login");
  });

  it("uses login.path when present", () => {
    expect(loginPathFromBody({ login: { path: "/oauth2/start?rd=/" } })).toBe("/oauth2/start?rd=/");
  });
});

describe("redirectIfDashboardUnauth", () => {
  it("redirects once for dashboard_unauthenticated", async () => {
    const hits: string[] = [];
    setSessionRedirectAssignForTests((url) => hits.push(url));
    const body = {
      detail: "authentication required",
      code: DASHBOARD_UNAUTHENTICATED,
      login: { path: "/login" },
    };
    const res = new Response(JSON.stringify(body), { status: 401 });
    await redirectIfDashboardUnauth(res);
    await redirectIfDashboardUnauth(res);
    expect(hits).toEqual(["/login"]);
  });

  it("ignores GitHub-style 401 without dashboard code", async () => {
    const hits: string[] = [];
    setSessionRedirectAssignForTests((url) => hits.push(url));
    const res = new Response(
      JSON.stringify({
        detail: "GitHub session required. Open Add new service and sign in.",
      }),
      { status: 401 },
    );
    await redirectIfDashboardUnauth(res);
    expect(hits).toEqual([]);
  });

  it("reloads the document once for a manual auth redirect", () => {
    const hits: string[] = [];
    setSessionRedirectAssignForTests((url) => hits.push(url));
    const res = new Response(null, { status: 302 });
    redirectIfAuthChallenge(res);
    redirectIfAuthChallenge(res);
    expect(hits).toEqual(["/"]);
  });

  it("treats an opaque redirect as a login challenge", () => {
    const hits: string[] = [];
    setSessionRedirectAssignForTests((url) => hits.push(url));
    redirectIfAuthChallenge({
      type: "opaqueredirect",
      status: 0,
    } as Response);
    expect(hits).toEqual(["/"]);
  });

  it("ignores a successful API response", () => {
    const hits: string[] = [];
    setSessionRedirectAssignForTests((url) => hits.push(url));
    redirectIfAuthChallenge(new Response("{}", { status: 200 }));
    expect(hits).toEqual([]);
  });

  it("ignores non-401", async () => {
    const hits: string[] = [];
    setSessionRedirectAssignForTests((url) => hits.push(url));
    const res = new Response(JSON.stringify({ code: DASHBOARD_UNAUTHENTICATED }), {
      status: 403,
    });
    await redirectIfDashboardUnauth(res);
    expect(hits).toEqual([]);
  });
});
