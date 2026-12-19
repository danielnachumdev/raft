/** JSON fetch stand-in for SPA API client tests (fictional payloads only). */

import {
  resetSessionRedirectForTests,
  setSessionRedirectAssignForTests,
} from "../../src/shared/api/sessionRedirect.ts";

export type FetchCall = { url: string; method: string; init?: RequestInit };

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

export function textResponse(text: string, status = 200): Response {
  return new Response(text, { status });
}

export function installJsonFetch(
  handler: (url: string, init?: RequestInit) => Response | Promise<Response>,
): { calls: FetchCall[]; restore: () => void } {
  const calls: FetchCall[] = [];
  const original = globalThis.fetch;
  resetSessionRedirectForTests();
  setSessionRedirectAssignForTests(() => {
    /* keep tests on the current page */
  });
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push({
      url,
      method: (init?.method ?? "GET").toUpperCase(),
      init,
    });
    return handler(url, init);
  }) as typeof fetch;
  return {
    calls,
    restore() {
      globalThis.fetch = original;
      resetSessionRedirectForTests();
      setSessionRedirectAssignForTests(() => {
        /* restore between tests */
      });
    },
  };
}
