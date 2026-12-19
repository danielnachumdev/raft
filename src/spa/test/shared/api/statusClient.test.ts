import { afterEach, describe, expect, it } from "vitest";
import {
  fetchStatus,
  serviceLogsPath,
  servicePath,
} from "../../../src/shared/api/status.ts";
import { installJsonFetch, jsonResponse } from "../../helpers/jsonFetch.ts";

let restore: (() => void) | undefined;

afterEach(() => {
  restore?.();
  restore = undefined;
});

describe("status paths", () => {
  it("encodes service names in service and logs routes", () => {
    expect(servicePath("demo api")).toBe("/service/demo%20api");
    expect(serviceLogsPath("demo-api")).toBe("/service/demo-api#logs");
  });
});

describe("fetchStatus", () => {
  it("returns the status payload", async () => {
    const payload = {
      host: { hostname: "demo-host" },
      containers: [],
      control_plane: [],
      apps: [],
    };
    const mock = installJsonFetch((url) => {
      expect(url).toBe("/api/status");
      return jsonResponse(payload);
    });
    restore = mock.restore;
    expect(await fetchStatus()).toEqual(payload);
  });

  it("throws on a non-OK status response", async () => {
    const mock = installJsonFetch(() => jsonResponse({ detail: "down" }, 503));
    restore = mock.restore;
    await expect(fetchStatus()).rejects.toThrow("status 503");
  });
});
