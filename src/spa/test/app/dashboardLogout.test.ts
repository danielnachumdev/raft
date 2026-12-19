import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { runLogout } from "../../src/app/useDashboardSession.ts";
import {
  installJsonFetch,
  jsonResponse,
} from "../helpers/jsonFetch.ts";

const assigned: string[] = [];
let previousWindow: unknown;
let restoreFetch: (() => void) | undefined;

beforeEach(() => {
  assigned.length = 0;
  previousWindow = (globalThis as { window?: unknown }).window;
  (globalThis as { window: unknown }).window = {
    location: {
      assign: (url: string) => {
        assigned.push(url);
      },
    },
  };
});

afterEach(() => {
  restoreFetch?.();
  restoreFetch = undefined;
  (globalThis as { window?: unknown }).window = previousWindow;
});

describe("runLogout", () => {
  it("navigates when the hint is a GET path", async () => {
    await runLogout({ kind: "navigate", path: "/oauth/logout" });
    expect(assigned).toEqual(["/oauth/logout"]);
  });

  it("posts and follows the server next path", async () => {
    const mock = installJsonFetch((url, init) => {
      expect(url).toBe("/logout");
      expect(init?.method).toBe("POST");
      return jsonResponse({ next: "/login?done=1" });
    });
    restoreFetch = mock.restore;
    await runLogout({ kind: "post", path: "/logout" });
    expect(assigned).toEqual(["/login?done=1"]);
  });

  it("still leaves the session UI when the POST fails", async () => {
    const mock = installJsonFetch(() => jsonResponse({ detail: "nope" }, 500));
    restoreFetch = mock.restore;
    await runLogout({ kind: "post", path: "/logout", next: "/signed-out" });
    expect(assigned).toEqual(["/signed-out"]);
  });
});
