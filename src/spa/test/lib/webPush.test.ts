import { afterEach, describe, expect, it } from "vitest";
import {
  pushNeedsHomeScreen,
  pushSupported,
} from "../../src/lib/webPush.ts";

const previous = {
  window: (globalThis as { window?: unknown }).window,
  navigator: globalThis.navigator,
};

afterEach(() => {
  (globalThis as { window?: unknown }).window = previous.window;
  Object.defineProperty(globalThis, "navigator", {
    value: previous.navigator,
    configurable: true,
  });
});

describe("pushSupported", () => {
  it("is false in the node test environment", () => {
    expect(pushSupported()).toBe(false);
  });

  it("is true when window and push APIs exist", () => {
    (globalThis as { window: unknown }).window = {
      PushManager: function PushManager() {},
      Notification: function Notification() {},
    };
    Object.defineProperty(globalThis, "navigator", {
      value: { serviceWorker: {}, userAgent: "TestBrowser" },
      configurable: true,
    });
    expect(pushSupported()).toBe(true);
    expect(pushNeedsHomeScreen()).toBe(false);
  });
});

describe("pushNeedsHomeScreen", () => {
  it("asks iOS browsers to install when push APIs are missing", () => {
    Object.defineProperty(globalThis, "navigator", {
      value: { userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)" },
      configurable: true,
    });
    expect(pushNeedsHomeScreen()).toBe(true);
  });
});
