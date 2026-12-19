import { afterEach, describe, expect, it } from "vitest";
import { appResourceCache } from "../../../src/shared/cache/index.ts";
import {
  fetchPurgePreview,
  fetchService,
  postPurge,
  postServiceAction,
} from "../../../src/shared/api/service.ts";
import { installJsonFetch, jsonResponse } from "../../helpers/jsonFetch.ts";

let restore: (() => void) | undefined;

afterEach(() => {
  restore?.();
  restore = undefined;
  appResourceCache.clear();
});

describe("fetchService errors", () => {
  it("throws not found and generic status errors", async () => {
    const missing = installJsonFetch(() => jsonResponse({}, 404));
    restore = missing.restore;
    await expect(fetchService("gone")).rejects.toThrow("not found");
    missing.restore();
    appResourceCache.clear();

    const failed = installJsonFetch(() => jsonResponse({}, 500));
    restore = failed.restore;
    await expect(fetchService("demo-api")).rejects.toThrow("service 500");
  });
});

describe("postServiceAction errors", () => {
  it("throws the API detail when an action fails", async () => {
    const mock = installJsonFetch(() =>
      jsonResponse({ detail: "already down" }, 409),
    );
    restore = mock.restore;
    await expect(postServiceAction("demo-api", "down")).rejects.toThrow(
      "already down",
    );
  });
});

describe("purge APIs", () => {
  it("loads the preview and posts a purge", async () => {
    const preview = { ok: true, action: "purge_preview", reclaimable_bytes: 1 };
    const result = { ok: true, action: "purge", reclaimed_bytes: 1 };
    const mock = installJsonFetch((url, init) => {
      if (url === "/api/purge" && (init?.method ?? "GET") === "GET") {
        return jsonResponse(preview);
      }
      if (url === "/api/purge" && init?.method === "POST") {
        return jsonResponse(result);
      }
      throw new Error(`unexpected ${url}`);
    });
    restore = mock.restore;
    expect(await fetchPurgePreview()).toEqual(preview);
    expect(await postPurge()).toEqual(result);
  });

  it("throws details when purge endpoints fail", async () => {
    const mock = installJsonFetch((_url, init) => {
      if ((init?.method ?? "GET") === "GET") {
        return jsonResponse({ detail: "docker missing" }, 500);
      }
      return jsonResponse({}, 503);
    });
    restore = mock.restore;
    await expect(fetchPurgePreview()).rejects.toThrow("docker missing");
    await expect(postPurge()).rejects.toThrow("purge failed (503)");
  });
});
