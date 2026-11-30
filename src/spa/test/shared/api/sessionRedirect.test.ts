import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import {
  DASHBOARD_UNAUTHENTICATED,
  authCodeFromBody,
  loginPathFromBody,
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
    assert.equal(
      authCodeFromBody({ code: DASHBOARD_UNAUTHENTICATED }),
      DASHBOARD_UNAUTHENTICATED,
    );
    assert.equal(authCodeFromBody({ code: "  x  " }), "x");
    assert.equal(authCodeFromBody({ detail: "authentication required" }), null);
    assert.equal(authCodeFromBody(null), null);
  });
});

describe("loginPathFromBody", () => {
  it("defaults to /login", () => {
    assert.equal(loginPathFromBody(null), "/login");
    assert.equal(loginPathFromBody({}), "/login");
    assert.equal(loginPathFromBody({ login: {} }), "/login");
  });

  it("uses login.path when present", () => {
    assert.equal(
      loginPathFromBody({ login: { path: "/oauth2/start?rd=/" } }),
      "/oauth2/start?rd=/",
    );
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
    assert.deepEqual(hits, ["/login"]);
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
    assert.deepEqual(hits, []);
  });

  it("ignores non-401", async () => {
    const hits: string[] = [];
    setSessionRedirectAssignForTests((url) => hits.push(url));
    const res = new Response(JSON.stringify({ code: DASHBOARD_UNAUTHENTICATED }), {
      status: 403,
    });
    await redirectIfDashboardUnauth(res);
    assert.deepEqual(hits, []);
  });
});
