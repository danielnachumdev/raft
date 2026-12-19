import { describe, expect, it } from "vitest";
import {
  CachedResourceProxy,
  DEFAULT_RESOURCE_CACHE_TTL_MS,
  ResourceCache,
  resourceId,
  resourceIdString,
} from "../../../src/shared/cache/index.ts";

describe("resourceId", () => {
  it("formats namespace:key", () => {
    expect(resourceIdString(resourceId("fw", "doc"))).toBe("fw:doc");
  });
});

describe("ResourceCache", () => {
  it("defaults ttl to 10 minutes", async () => {
    expect(DEFAULT_RESOURCE_CACHE_TTL_MS).toBe(10 * 60 * 1000);

    let now = 1_000;
    const cache = new ResourceCache({ now: () => now });
    const id = resourceId("demo", "default-ttl");
    let reads = 0;
    const source = {
      read: async () => {
        reads += 1;
        return reads;
      },
    };

    expect(await cache.readThrough(id, source)).toBe(1);
    now = 1_000 + DEFAULT_RESOURCE_CACHE_TTL_MS;
    expect(await cache.readThrough(id, source)).toBe(1);
    expect(reads).toBe(1);

    now = 1_000 + DEFAULT_RESOURCE_CACHE_TTL_MS + 1;
    expect(cache.peek(id)).toBe(null);
    expect(await cache.readThrough(id, source)).toBe(2);
    expect(reads).toBe(2);
  });

  it("misses then stores a read-through", async () => {
    let reads = 0;
    const cache = new ResourceCache({ ttlMs: 60_000 });
    const id = resourceId("demo", "item");
    const source = {
      read: async () => {
        reads += 1;
        return { n: reads };
      },
    };

    expect(cache.peek(id)).toBe(null);
    const first = await cache.readThrough(id, source);
    expect(first).toEqual({ n: 1 });
    expect(reads).toBe(1);

    const second = await cache.readThrough(id, source);
    expect(second).toEqual({ n: 1 });
    expect(reads).toBe(1);
  });

  it("expires entries after ttl", async () => {
    let now = 1_000;
    const cache = new ResourceCache({ ttlMs: 100, now: () => now });
    const id = resourceId("demo", "ttl");
    let reads = 0;
    const source = {
      read: async () => {
        reads += 1;
        return reads;
      },
    };

    expect(await cache.readThrough(id, source)).toBe(1);
    now = 1_050;
    expect(await cache.readThrough(id, source)).toBe(1);
    now = 1_101;
    expect(cache.peek(id)).toBe(null);
    expect(await cache.readThrough(id, source)).toBe(2);
  });

  it("invalidates one key or a whole namespace", () => {
    const cache = new ResourceCache();
    cache.set(resourceId("a", "1"), "x");
    cache.set(resourceId("a", "2"), "y");
    cache.set(resourceId("b", "1"), "z");

    cache.invalidate(resourceId("a", "1"));
    expect(cache.peek(resourceId("a", "1"))).toBe(null);
    expect(cache.peek(resourceId("a", "2"))).toBe("y");

    cache.invalidateNamespace("a");
    expect(cache.peek(resourceId("a", "2"))).toBe(null);
    expect(cache.peek(resourceId("b", "1"))).toBe("z");
  });
});

describe("CachedResourceProxy CRUD", () => {
  it("read hits cache; write replaces; mutateAndInvalidate drops", async () => {
    const cache = new ResourceCache({ ttlMs: 60_000 });
    const id = resourceId("channels", "list");
    let remote = ["a"];
    let reads = 0;

    const proxy = new CachedResourceProxy(cache, id, {
      read: async () => {
        reads += 1;
        return [...remote];
      },
    });

    expect(await proxy.read()).toEqual(["a"]);
    expect(await proxy.read()).toEqual(["a"]);
    expect(reads).toBe(1);

    await proxy.write(async () => {
      remote = ["a", "b"];
      return [...remote];
    });
    expect(await proxy.read()).toEqual(["a", "b"]);
    expect(reads).toBe(1);

    await proxy.mutateAndInvalidate(async () => {
      remote = ["a"];
      return { ok: true as const, deleted: "b" };
    });
    expect(cache.peek(id)).toBe(null);
    expect(await proxy.read()).toEqual(["a"]);
    expect(reads).toBe(2);
  });

  it("refresh bypasses ttl and replaces the entry", async () => {
    const cache = new ResourceCache({ ttlMs: 60_000 });
    const id = resourceId("demo", "refresh");
    let value = 1;
    const proxy = new CachedResourceProxy(cache, id, {
      read: async () => value,
    });

    expect(await proxy.read()).toBe(1);
    value = 2;
    expect(await proxy.refresh()).toBe(2);
    expect(await proxy.read()).toBe(2);
  });
});
