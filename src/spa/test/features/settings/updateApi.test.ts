import { afterEach, describe, expect, it } from "vitest";
import {
  applyUpdate,
  fetchUpdateStatus,
} from "../../../src/features/settings/updateApi.ts";
import {
  installJsonFetch,
  jsonResponse,
} from "../../helpers/jsonFetch.ts";

let restore: (() => void) | undefined;

afterEach(() => {
  restore?.();
  restore = undefined;
});

describe("update API", () => {
  it("loads status and applies with an optional ref", async () => {
    const status = {
      current: "0.1.0",
      currentLine: "raft 0.1.0",
      latestTag: "v0.2.0",
      latestVersion: "0.2.0",
      updateAvailable: true,
      releaseUrl: "https://example.com/releases/v0.2.0",
      state: "update_available",
      message: "Update available",
    };
    const applied = {
      alreadyCurrent: false,
      beforeLine: "raft 0.1.0",
      afterLine: "raft 0.2.0",
      nextSteps: null,
    };
    const mock = installJsonFetch((url, init) => {
      if (url === "/api/update/status") return jsonResponse(status);
      if (url === "/api/update" && init?.method === "POST") {
        expect(init.body).toBe(JSON.stringify({ ref: "v0.2.0" }));
        return jsonResponse(applied);
      }
      throw new Error(`${url} ${init?.method}`);
    });
    restore = mock.restore;
    expect(await fetchUpdateStatus()).toEqual(status);
    expect(await applyUpdate("v0.2.0")).toEqual(applied);
  });

  it("posts an empty body when no ref is given", async () => {
    const mock = installJsonFetch((url, init) => {
      expect(url).toBe("/api/update");
      expect(init?.body).toBe(JSON.stringify({}));
      return jsonResponse({
        alreadyCurrent: true,
        beforeLine: null,
        afterLine: null,
        nextSteps: null,
      });
    });
    restore = mock.restore;
    await applyUpdate();
  });

  it("throws details on failure", async () => {
    const mock = installJsonFetch(() =>
      jsonResponse({ detail: "update blocked" }, 409),
    );
    restore = mock.restore;
    await expect(fetchUpdateStatus()).rejects.toThrow("update blocked");
  });
});
