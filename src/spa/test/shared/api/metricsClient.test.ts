import { afterEach, describe, expect, it } from "vitest";
import {
  fetchHttpMetrics,
  fetchMetrics,
} from "../../../src/shared/api/metrics.ts";
import { installJsonFetch, jsonResponse } from "../../helpers/jsonFetch.ts";

let restore: (() => void) | undefined;

afterEach(() => {
  restore?.();
  restore = undefined;
});

const payload = {
  window_seconds: 3600,
  from: "a",
  to: "b",
  cursor: null,
  available: [],
  series: [],
};

describe("fetchMetrics", () => {
  it("sends window, since, range, and service filters", async () => {
    const mock = installJsonFetch((url) => {
      expect(url.startsWith("/api/metrics?")).toBe(true);
      expect(url).toContain("window=3600");
      expect(url).toContain("since=cursor-1");
      expect(url).toContain("start=2026-10-19T10%3A00%3A00.000Z");
      expect(url).toContain("end=2026-10-19T11%3A00%3A00.000Z");
      expect(url).toContain("services=demo-api%2Cdemo-web");
      return jsonResponse(payload);
    });
    restore = mock.restore;
    expect(
      await fetchMetrics({
        window: 3600,
        since: "cursor-1",
        start: "2026-10-19T10:00:00.000Z",
        end: "2026-10-19T11:00:00.000Z",
        services: ["demo-api", "demo-web"],
      }),
    ).toEqual(payload);
  });

  it("omits empty optional query fields", async () => {
    const mock = installJsonFetch((url) => {
      expect(url).toBe("/api/metrics?window=900");
      return jsonResponse(payload);
    });
    restore = mock.restore;
    await fetchMetrics({ window: 900, services: [] });
  });

  it("throws the API detail on failure", async () => {
    const mock = installJsonFetch(() =>
      jsonResponse({ detail: "metrics busy" }, 500),
    );
    restore = mock.restore;
    await expect(fetchMetrics({ window: 60 })).rejects.toThrow("metrics busy");
  });
});

describe("fetchHttpMetrics", () => {
  it("hits the HTTP edge metrics path", async () => {
    const mock = installJsonFetch((url) => {
      expect(url).toBe("/api/metrics/http?window=3600");
      return jsonResponse(payload);
    });
    restore = mock.restore;
    await fetchHttpMetrics({ window: 3600 });
  });

  it("falls back to the status code when the body has no detail", async () => {
    const mock = installJsonFetch(() => jsonResponse({}, 502));
    restore = mock.restore;
    await expect(fetchHttpMetrics({ window: 60 })).rejects.toThrow(
      "metrics 502",
    );
  });
});
