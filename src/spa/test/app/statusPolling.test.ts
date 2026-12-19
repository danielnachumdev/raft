import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  bindStatusPolling,
  tabIsVisible,
} from "../../src/app/statusPolling.ts";

let visible = true;
let onVisibility: (() => void) | undefined;
let previousWindow: unknown;
let previousDocument: unknown;
const timers = new Map<number, () => void>();
let nextTimer = 1;

beforeEach(() => {
  visible = true;
  onVisibility = undefined;
  timers.clear();
  nextTimer = 1;
  previousWindow = (globalThis as { window?: unknown }).window;
  previousDocument = (globalThis as { document?: unknown }).document;
  (globalThis as { window: unknown }).window = {
    setInterval: (fn: () => void) => {
      const id = nextTimer;
      nextTimer += 1;
      timers.set(id, fn);
      return id;
    },
    clearInterval: (id: number) => {
      timers.delete(id);
    },
  };
  (globalThis as { document: unknown }).document = {
    get visibilityState() {
      return visible ? "visible" : "hidden";
    },
    addEventListener: (_type: string, fn: () => void) => {
      onVisibility = fn;
    },
    removeEventListener: () => {
      onVisibility = undefined;
    },
  };
});

afterEach(() => {
  (globalThis as { window?: unknown }).window = previousWindow;
  (globalThis as { document?: unknown }).document = previousDocument;
  vi.restoreAllMocks();
});

describe("bindStatusPolling", () => {
  it("arms an interval while the tab is visible", () => {
    const ticks: string[] = [];
    const live: boolean[] = [];
    const stop = bindStatusPolling(
      () => ticks.push("tick"),
      (isLive) => live.push(isLive),
      1000,
    );
    expect(tabIsVisible()).toBe(true);
    expect(live).toEqual([true]);
    expect(timers.size).toBe(1);
    [...timers.values()][0]!();
    expect(ticks).toEqual(["tick"]);
    stop();
    expect(timers.size).toBe(0);
  });

  it("pauses when hidden and refetches when shown again", () => {
    const ticks: string[] = [];
    const live: boolean[] = [];
    const stop = bindStatusPolling(
      () => ticks.push("tick"),
      (isLive) => live.push(isLive),
      1000,
    );
    visible = false;
    onVisibility?.();
    expect(live.at(-1)).toBe(false);
    expect(timers.size).toBe(0);
    visible = true;
    onVisibility?.();
    expect(ticks).toEqual(["tick"]);
    expect(live.at(-1)).toBe(true);
    stop();
  });
});
