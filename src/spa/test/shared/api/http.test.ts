import { afterEach, describe, expect, it } from "vitest";
import { apiFetch } from "../../../src/shared/api/http.ts";
import {
  resetSessionRedirectForTests,
  setSessionRedirectAssignForTests,
} from "../../../src/shared/api/sessionRedirect.ts";

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
  resetSessionRedirectForTests();
  setSessionRedirectAssignForTests(() => {
    /* restore between tests */
  });
});

describe("apiFetch", () => {
  it("does not follow login redirects", async () => {
    const hits: string[] = [];
    setSessionRedirectAssignForTests((url) => hits.push(url));
    let seen: RequestInit | undefined;
    globalThis.fetch = (async (_input, init) => {
      seen = init;
      return new Response(null, { status: 302 });
    }) as typeof fetch;
    const res = await apiFetch("/api/status");
    expect(seen?.redirect).toBe("manual");
    expect(res.status).toBe(302);
    expect(hits).toEqual(["/"]);
  });

  it("keeps an explicit redirect mode", async () => {
    let seen: RequestInit | undefined;
    globalThis.fetch = (async (_input, init) => {
      seen = init;
      return new Response("{}", { status: 200 });
    }) as typeof fetch;
    await apiFetch("/api/status", { redirect: "error" });
    expect(seen?.redirect).toBe("error");
  });
});
