import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  applyTheme,
  readStoredTheme,
  resolveTheme,
  setTheme,
  systemTheme,
  toggleTheme,
} from "../../../src/shared/chrome/theme.ts";

type HtmlEl = { dataset: { theme?: string }; style: { colorScheme?: string } };

const store = new Map<string, string>();
let html: HtmlEl;
let dark = false;
let previousWindow: unknown;
let previousDocument: unknown;

beforeEach(() => {
  store.clear();
  dark = false;
  html = { dataset: {}, style: {} };
  previousWindow = (globalThis as { window?: unknown }).window;
  previousDocument = (globalThis as { document?: unknown }).document;
  const localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
  };
  (globalThis as { window: unknown }).window = {
    localStorage,
    matchMedia: () => ({ matches: dark }),
  };
  (globalThis as { document: unknown }).document = { documentElement: html };
});

afterEach(() => {
  (globalThis as { window?: unknown }).window = previousWindow;
  (globalThis as { document?: unknown }).document = previousDocument;
});

describe("theme helpers", () => {
  it("reads stored light/dark and ignores junk", () => {
    expect(readStoredTheme()).toBe(null);
    store.set("raft-serve-theme", "dark");
    expect(readStoredTheme()).toBe("dark");
    store.set("raft-serve-theme", "neon");
    expect(readStoredTheme()).toBe(null);
  });

  it("uses OS preference when nothing is stored", () => {
    expect(systemTheme()).toBe("light");
    dark = true;
    expect(systemTheme()).toBe("dark");
    expect(resolveTheme()).toBe("dark");
    store.set("raft-serve-theme", "light");
    expect(resolveTheme()).toBe("light");
  });

  it("applies, persists, and toggles the theme", () => {
    applyTheme("dark");
    expect(html.dataset.theme).toBe("dark");
    expect(html.style.colorScheme).toBe("dark");
    setTheme("light");
    expect(store.get("raft-serve-theme")).toBe("light");
    expect(toggleTheme("light")).toBe("dark");
    expect(html.dataset.theme).toBe("dark");
  });
});
