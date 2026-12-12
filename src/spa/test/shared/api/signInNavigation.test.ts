import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  SIGN_IN_LOOP_WINDOW_MS,
  claimSignInRedirect,
  dropServiceWorkers,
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

describe("claimSignInRedirect", () => {
  it("allows the first redirect and blocks a second inside the window", () => {
    const storage = memoryStorage();
    assert.equal(claimSignInRedirect(storage, 1_000_000), true);
    assert.equal(claimSignInRedirect(storage, 1_000_500), false);
  });

  it("allows another redirect after the window", () => {
    const storage = memoryStorage();
    assert.equal(claimSignInRedirect(storage, 1_000_000), true);
    const later = 1_000_000 + SIGN_IN_LOOP_WINDOW_MS;
    assert.equal(claimSignInRedirect(storage, later), true);
  });

  it("allows when storage is missing or throws", () => {
    assert.equal(claimSignInRedirect(null, 1), true);
    const broken = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => undefined,
    };
    assert.equal(claimSignInRedirect(broken, 1), true);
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
