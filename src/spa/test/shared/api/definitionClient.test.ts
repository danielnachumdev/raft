import { afterEach, describe, expect, it } from "vitest";
import { fetchServiceDefinition } from "../../../src/shared/api/definition.ts";
import { installJsonFetch, jsonResponse } from "../../helpers/jsonFetch.ts";

let restore: (() => void) | undefined;

afterEach(() => {
  restore?.();
  restore = undefined;
});

describe("fetchServiceDefinition", () => {
  it("returns the applied YAML payload", async () => {
    const payload = {
      service: "demo-api",
      app: "demo",
      path: "apps/demo-api.yaml",
      yaml: "kind: App\n",
      eligible: true,
      reason: null,
    };
    const mock = installJsonFetch((url) => {
      expect(url).toBe("/api/service/demo-api/definition");
      return jsonResponse(payload);
    });
    restore = mock.restore;
    expect(await fetchServiceDefinition("demo-api")).toEqual(payload);
  });

  it("maps 404 and other failures to errors", async () => {
    const missing = installJsonFetch(() => jsonResponse({}, 404));
    restore = missing.restore;
    await expect(fetchServiceDefinition("gone")).rejects.toThrow("not found");
    missing.restore();

    const failed = installJsonFetch(() => jsonResponse({}, 500));
    restore = failed.restore;
    await expect(fetchServiceDefinition("demo-api")).rejects.toThrow(
      "definition 500",
    );
  });
});
