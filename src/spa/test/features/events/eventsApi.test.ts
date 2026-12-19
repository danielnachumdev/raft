import { afterEach, describe, expect, it } from "vitest";
import { fetchOpsEvents } from "../../../src/features/events/eventsApi.ts";
import {
  installJsonFetch,
  jsonResponse,
} from "../../helpers/jsonFetch.ts";

let restore: (() => void) | undefined;

afterEach(() => {
  restore?.();
  restore = undefined;
});

describe("fetchOpsEvents", () => {
  it("omits the query string when no filters are set", async () => {
    const payload = { from: "a", to: "b", hours: 24, count: 0, events: [] };
    const mock = installJsonFetch((url) => {
      expect(url).toBe("/api/events");
      return jsonResponse(payload);
    });
    restore = mock.restore;
    expect(await fetchOpsEvents()).toEqual(payload);
  });

  it("encodes hours, service, kind, and limit", async () => {
    const mock = installJsonFetch((url) => {
      expect(url).toContain("/api/events?");
      expect(url).toContain("hours=6");
      expect(url).toContain("service=demo-api");
      expect(url).toContain("kind=deployment");
      expect(url).toContain("limit=20");
      return jsonResponse({ from: "a", to: "b", hours: 6, count: 0, events: [] });
    });
    restore = mock.restore;
    await fetchOpsEvents({
      hours: 6,
      service: "demo-api",
      kind: "deployment",
      limit: 20,
    });
  });

  it("throws the API detail on failure", async () => {
    const mock = installJsonFetch(() =>
      jsonResponse({ detail: "events unavailable" }, 503),
    );
    restore = mock.restore;
    await expect(fetchOpsEvents({ hours: 1 })).rejects.toThrow(
      "events unavailable",
    );
  });
});
