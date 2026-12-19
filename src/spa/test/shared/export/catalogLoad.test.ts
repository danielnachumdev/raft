import { afterEach, describe, expect, it } from "vitest";
import { appResourceCache } from "../../../src/shared/cache/index.ts";
import { loadExportCatalog } from "../../../src/shared/export/catalog.ts";
import {
  installJsonFetch,
  jsonResponse,
} from "../../helpers/jsonFetch.ts";

let restore: (() => void) | undefined;

afterEach(() => {
  restore?.();
  restore = undefined;
  appResourceCache.clear();
});

describe("loadExportCatalog", () => {
  it("normalizes missing arrays to empty lists", async () => {
    const mock = installJsonFetch(() => jsonResponse({ logs: "nope" }));
    restore = mock.restore;
    expect(await loadExportCatalog()).toEqual({ logs: [], metrics: [] });
  });

  it("throws when the catalog request fails", async () => {
    const mock = installJsonFetch(() => jsonResponse({}, 503));
    restore = mock.restore;
    await expect(loadExportCatalog()).rejects.toThrow("exports 503");
  });
});
