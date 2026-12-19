import { afterEach, describe, expect, it } from "vitest";
import { fetchServiceHttpRequests } from "../../../src/shared/api/httpRequests.ts";
import { installJsonFetch, jsonResponse } from "../../helpers/jsonFetch.ts";

let restore: (() => void) | undefined;

afterEach(() => {
  restore?.();
  restore = undefined;
});

describe("fetchServiceHttpRequests", () => {
  it("requests the default limit and returns the payload", async () => {
    const payload = {
      service: "demo-api",
      eligible: true,
      reason: null,
      scaled_to_zero: false,
      limit: 100,
      privacy: {
        query_strings: "stripped",
        cookies_authorization_bodies: "omitted",
        path_max: 200,
        user_agent_max: 80,
      },
      requests: [],
    };
    const mock = installJsonFetch((url) => {
      expect(url).toBe("/api/service/demo-api/http-requests?limit=100");
      return jsonResponse(payload);
    });
    restore = mock.restore;
    expect(await fetchServiceHttpRequests("demo-api")).toEqual(payload);
  });

  it("maps 404 and other failures", async () => {
    const missing = installJsonFetch(() => jsonResponse({}, 404));
    restore = missing.restore;
    await expect(fetchServiceHttpRequests("gone", 10)).rejects.toThrow(
      "not found",
    );
    missing.restore();

    const failed = installJsonFetch(() => jsonResponse({}, 503));
    restore = failed.restore;
    await expect(fetchServiceHttpRequests("demo-api")).rejects.toThrow(
      "http-requests 503",
    );
  });
});
