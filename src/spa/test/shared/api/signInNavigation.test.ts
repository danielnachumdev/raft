import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  SIGN_IN_LOOP_WINDOW_MS,
  dropServiceWorkers,
  signInDelayMs,
} from "../../../src/shared/api/signInNavigation.ts";

function memoryStorage(): Pick<Storage, "getItem" | "setItem"> {
  const data = new Map<string, string>();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
  };
}

describe("signInDelayMs", () => {
  it("allows the first redirect and defers a second until the window ends", () => {
    const storage = memoryStorage();
    assert.equal(signInDelayMs(storage, 1_000_000), 0);
    assert.equal(signInDelayMs(storage, 1_000_500), SIGN_IN_LOOP_WINDOW_MS - 500);
  });

  it("allows (and re-arms) once the window has passed", () => {
    const storage = memoryStorage();
    assert.equal(signInDelayMs(storage, 1_000_000), 0);
    const later = 1_000_000 + SIGN_IN_LOOP_WINDOW_MS;
    assert.equal(signInDelayMs(storage, later), 0);
    assert.equal(signInDelayMs(storage, later + 1), SIGN_IN_LOOP_WINDOW_MS - 1);
  });

  it("allows when storage is missing or throws", () => {
    assert.equal(signInDelayMs(null, 1), 0);
    const broken = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => undefined,
    };
    assert.equal(signInDelayMs(broken, 1), 0);
  });
});

describe("dropServiceWorkers", () => {
  it("unregisters every registration", async () => {
    let dropped = 0;
    const reg = {
      unregister: async () => {
        dropped += 1;
        return true;
      },
    } as unknown as ServiceWorkerRegistration;
    await dropServiceWorkers({ getRegistrations: async () => [reg, reg] });
    assert.equal(dropped, 2);
  });

  it("tolerates a missing or failing container", async () => {
    await dropServiceWorkers(undefined);
    await dropServiceWorkers({
      getRegistrations: async () => {
        throw new Error("insecure context");
      },
    });
  });
});
