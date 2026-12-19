import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CACHE_TTL_MS,
  invalidateMetrics,
  invalidateStatus,
  peekMetrics,
  peekStatus,
  putMetrics,
  putStatus,
  refreshStatus,
} from "../../src/shared/dashboardCache.ts";
import type { MetricsPayload, StatusPayload } from "../../src/shared/api/index.ts";
import { installJsonFetch, jsonResponse } from "../helpers/jsonFetch.ts";
import { installMemorySessionStorage } from "../helpers/memorySessionStorage.ts";

const status: StatusPayload = {
  host: { hostname: "demo-host" },
  containers: [],
  control_plane: [],
  apps: [],
};

const metrics: MetricsPayload = {
  window_seconds: 3600,
  from: "a",
  to: "b",
  cursor: null,
  available: [],
  series: [],
};

let restoreFetch: (() => void) | undefined;

beforeEach(() => {
  installMemorySessionStorage();
  invalidateStatus();
  invalidateMetrics();
});

afterEach(() => {
  restoreFetch?.();
  restoreFetch = undefined;
  invalidateStatus();
  invalidateMetrics();
  vi.restoreAllMocks();
});

describe("status cache", () => {
  it("round-trips through memory and sessionStorage", () => {
    putStatus(status);
    expect(peekStatus()).toEqual(status);
    invalidateStatus();
    putStatus(status);
    expect(peekStatus()?.host.hostname).toBe("demo-host");
  });

  it("hydrates from sessionStorage after a cold peek", () => {
    putStatus(status);
    // Drop the in-memory copy by writing a fresh session snapshot then
    // invalidating only memory through a stale rewrite of the module cache.
    sessionStorage.setItem(
      "raft.serve.status.v1",
      JSON.stringify({ fetchedAt: Date.now(), payload: status }),
    );
    invalidateStatus();
    sessionStorage.setItem(
      "raft.serve.status.v1",
      JSON.stringify({ fetchedAt: Date.now(), payload: status }),
    );
    expect(peekStatus()).toEqual(status);
  });

  it("drops expired or corrupt session entries", () => {
    sessionStorage.setItem(
      "raft.serve.status.v1",
      JSON.stringify({
        fetchedAt: Date.now() - CACHE_TTL_MS - 1,
        payload: status,
      }),
    );
    expect(peekStatus()).toBe(null);
    sessionStorage.setItem("raft.serve.status.v1", "{not-json");
    expect(peekStatus()).toBe(null);
  });

  it("refreshes status from the API", async () => {
    const mock = installJsonFetch(() => jsonResponse(status));
    restoreFetch = mock.restore;
    expect(await refreshStatus()).toEqual(status);
    expect(peekStatus()).toEqual(status);
  });
});

describe("metrics cache", () => {
  it("stores and invalidates metrics keys", () => {
    putMetrics("win:3600", metrics);
    expect(peekMetrics("win:3600")).toEqual(metrics);
    invalidateMetrics();
    expect(peekMetrics("win:3600")).toBe(null);
  });

  it("hydrates metrics from sessionStorage", () => {
    putMetrics("win:900", metrics);
    invalidateMetrics();
    sessionStorage.setItem(
      "raft.serve.metrics.v1.win:900",
      JSON.stringify({ fetchedAt: Date.now(), payload: metrics }),
    );
    expect(peekMetrics("win:900")).toEqual(metrics);
  });
});
