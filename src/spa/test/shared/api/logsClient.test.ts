import { afterEach, describe, expect, it } from "vitest";
import {
  fetchServiceLogs,
  openServiceLogsFollow,
  serviceLogsFollowUrl,
} from "../../../src/shared/api/logs.ts";
import {
  installJsonFetch,
  jsonResponse,
  textResponse,
} from "../../helpers/jsonFetch.ts";

let restore: (() => void) | undefined;

afterEach(() => {
  restore?.();
  restore = undefined;
});

describe("serviceLogsFollowUrl", () => {
  it("encodes the service and tail", () => {
    expect(serviceLogsFollowUrl("demo api", 40)).toBe(
      "/api/service/demo%20api/logs/follow?tail=40",
    );
  });
});

describe("fetchServiceLogs", () => {
  it("returns the snapshot payload", async () => {
    const payload = { service: "demo-api", tail: 100, text: "ok" };
    const mock = installJsonFetch((url) => {
      expect(url).toBe("/api/service/demo-api/logs?tail=100");
      return jsonResponse(payload);
    });
    restore = mock.restore;
    expect(await fetchServiceLogs("demo-api")).toEqual(payload);
  });

  it("throws the API detail when the snapshot fails", async () => {
    const mock = installJsonFetch(() =>
      jsonResponse({ detail: "logs disabled" }, 403),
    );
    restore = mock.restore;
    await expect(fetchServiceLogs("demo-api", 20)).rejects.toThrow(
      "logs disabled",
    );
  });
});

describe("openServiceLogsFollow", () => {
  it("yields SSE data lines and joins multi-line payloads", async () => {
    const body =
      "event: log\ndata: first\n\n" + "data: second\ndata: line\n\n" + ": ping\n\n";
    const mock = installJsonFetch(() => textResponse(body));
    restore = mock.restore;
    const signal = new AbortController().signal;
    const gen = await openServiceLogsFollow("demo-api", 10, signal);
    const lines: string[] = [];
    for await (const line of gen) lines.push(line);
    expect(lines).toEqual(["first", "second\nline"]);
  });

  it("throws when the follow response is not OK", async () => {
    const mock = installJsonFetch(() =>
      jsonResponse({ detail: "unknown service" }, 404),
    );
    restore = mock.restore;
    const signal = new AbortController().signal;
    await expect(
      openServiceLogsFollow("missing", 10, signal),
    ).rejects.toThrow("unknown service");
  });

  it("throws when the follow body is empty", async () => {
    const mock = installJsonFetch(
      () =>
        ({
          ok: true,
          status: 200,
          body: null,
          headers: new Headers(),
          clone() {
            return this;
          },
          json: async () => null,
        }) as unknown as Response,
    );
    restore = mock.restore;
    const signal = new AbortController().signal;
    await expect(openServiceLogsFollow("demo-api", 10, signal)).rejects.toThrow(
      "logs follow failed (empty body)",
    );
  });
});
