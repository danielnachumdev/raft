import { afterEach, describe, expect, it } from "vitest";
import type { MetricsSeries } from "../../../../src/shared/api/index.ts";
import {
  fetchPlanes,
  pollPlanes,
} from "../../../../src/features/trends/panel/trendsPoll.ts";
import {
  installJsonFetch,
  jsonResponse,
} from "../../../helpers/jsonFetch.ts";

function series(
  id: string,
  points: { t: string; cpu_percent: number }[],
): MetricsSeries {
  return {
    id,
    label: id,
    kind: "container",
    role: "app",
    points,
  };
}

describe("fetchPlanes / pollPlanes", () => {
  let restore: (() => void) | undefined;

  afterEach(() => {
    restore?.();
    restore = undefined;
  });

  it("fetches selected planes and records cursors", async () => {
    const mock = installJsonFetch((url) => {
      if (url.startsWith("/api/metrics/http?")) {
        return jsonResponse({
          window_seconds: 60,
          from: "a",
          to: "b",
          cursor: "http-1",
          available: [],
          series: [series("edge", [{ t: "t1", cpu_percent: 2 }])],
        });
      }
      return jsonResponse({
        window_seconds: 60,
        from: "a",
        to: "b",
        cursor: "res-1",
        available: [],
        series: [series("demo-api", [{ t: "t1", cpu_percent: 1 }])],
      });
    });
    restore = mock.restore;
    const got = await fetchPlanes(["resources", "http"], { window: 60 });
    expect(got.cursors).toEqual({ resources: "res-1", http: "http-1" });
    expect(got.payload.series.map((s) => s.id).sort()).toEqual([
      "demo-api",
      "edge",
    ]);
  });

  it("merges poll deltas and ignores transient errors", async () => {
    const mock = installJsonFetch(() =>
      jsonResponse({
        window_seconds: 60,
        from: "a",
        to: "b",
        cursor: "res-2",
        available: [
          {
            id: "demo-api",
            label: "demo-api",
            kind: "container",
            role: "app",
          },
        ],
        series: [series("demo-api", [{ t: "t2", cpu_percent: 5 }])],
        events: [],
      }),
    );
    restore = mock.restore;
    let current = [series("demo-api", [{ t: "t1", cpu_percent: 1 }])];
    await pollPlanes(
      { window: 60 },
      ["resources"],
      { resources: "res-1" },
      (updater) => {
        current = typeof updater === "function" ? updater(current) : updater;
      },
      () => undefined,
      () => undefined,
      () => undefined,
    );
    expect(current[0]?.points.map((p) => p.t)).toEqual(["t1", "t2"]);

    mock.restore();
    const failing = installJsonFetch(() => jsonResponse({}, 500));
    restore = failing.restore;
    await pollPlanes(
      { window: 60 },
      [],
      {},
      () => undefined,
      () => undefined,
      () => undefined,
      () => undefined,
    );
  });
});
