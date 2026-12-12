import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import {
  BUILD_HEADER,
  buildRefreshStep,
  refreshIfStaleBuild,
  setBuildRefreshEffectsForTests,
} from "../../../src/shared/api/buildRefresh.ts";

const base = { bundle: "b1", served: "b2", attempted: null, editing: false };

describe("buildRefreshStep", () => {
  it("does nothing when ids match or either is missing", () => {
    assert.equal(buildRefreshStep({ ...base, served: "b1" }), "none");
    assert.equal(buildRefreshStep({ ...base, bundle: null }), "none");
    assert.equal(buildRefreshStep({ ...base, served: null }), "none");
  });

  it("reloads on a mismatch it has not reloaded for yet", () => {
    assert.equal(buildRefreshStep(base), "reload");
    assert.equal(buildRefreshStep({ ...base, attempted: "b0" }), "reload");
  });

  it("only notifies once this tab already reloaded for the served id", () => {
    assert.equal(buildRefreshStep({ ...base, attempted: "b2" }), "notify");
  });

  it("only notifies when the attempt cannot be recorded", () => {
    assert.equal(buildRefreshStep({ ...base, attempted: undefined }), "notify");
  });

  it("defers while the operator is editing", () => {
    assert.equal(buildRefreshStep({ ...base, editing: true }), "defer");
  });
});

function served(id: string | null, status = 200): Response {
  const headers = id ? { [BUILD_HEADER]: id } : undefined;
  return new Response("{}", { status, headers });
}

describe("refreshIfStaleBuild", () => {
  let calls: string[];
  let editing: boolean;
  let stored: boolean;

  beforeEach(() => {
    calls = [];
    editing = false;
    stored = true;
    setBuildRefreshEffectsForTests({
      bundleId: () => "b1",
      attempted: () => null,
      record: (id) => {
        calls.push(`record:${id}`);
        return stored;
      },
      editing: () => editing,
      reload: async () => {
        calls.push("reload");
      },
      notify: () => calls.push("notify"),
    });
  });

  it("records the served id then reloads, once per page", async () => {
    await refreshIfStaleBuild(served("b2"));
    await refreshIfStaleBuild(served("b2"));
    assert.deepEqual(calls, ["record:b2", "reload"]);
  });

  it("ignores matching builds and responses without the header", async () => {
    await refreshIfStaleBuild(served("b1"));
    await refreshIfStaleBuild(served(null));
    assert.deepEqual(calls, []);
  });

  it("leaves 401s to the sign-in redirect", async () => {
    await refreshIfStaleBuild(served("b2", 401));
    assert.deepEqual(calls, []);
  });

  it("retries on a later response after deferring", async () => {
    editing = true;
    await refreshIfStaleBuild(served("b2"));
    assert.deepEqual(calls, []);
    editing = false;
    await refreshIfStaleBuild(served("b2"));
    assert.deepEqual(calls, ["record:b2", "reload"]);
  });

  it("notifies instead of reloading when the attempt cannot be stored", async () => {
    stored = false;
    await refreshIfStaleBuild(served("b2"));
    assert.deepEqual(calls, ["record:b2", "notify"]);
  });

  it("notifies once after a reload already happened for this id", async () => {
    setBuildRefreshEffectsForTests({
      bundleId: () => "b1",
      attempted: () => "b2",
      notify: () => calls.push("notify"),
    });
    await refreshIfStaleBuild(served("b2"));
    await refreshIfStaleBuild(served("b2"));
    assert.deepEqual(calls, ["notify"]);
  });

  it("is inert without a baked bundle id (dev / tests)", async () => {
    setBuildRefreshEffectsForTests({ notify: () => calls.push("notify") });
    await refreshIfStaleBuild(served("b2"));
    assert.deepEqual(calls, []);
  });
});
