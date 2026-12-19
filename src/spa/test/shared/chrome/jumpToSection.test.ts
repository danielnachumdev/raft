import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { jumpToSection } from "../../../src/shared/chrome/scrollSpy.ts";

let previousDocument: unknown;
let previousWindow: unknown;
const scrolled: string[] = [];
const hashes: string[] = [];

beforeEach(() => {
  scrolled.length = 0;
  hashes.length = 0;
  previousDocument = (globalThis as { document?: unknown }).document;
  previousWindow = (globalThis as { window?: unknown }).window;
  (globalThis as { document: unknown }).document = {
    getElementById: (id: string) =>
      id === "logs"
        ? {
            scrollIntoView: () => {
              scrolled.push(id);
            },
          }
        : null,
  };
  (globalThis as { window: unknown }).window = {
    history: {
      state: null,
      replaceState: (_state: unknown, _title: string, hash: string) => {
        hashes.push(hash);
      },
    },
  };
});

afterEach(() => {
  (globalThis as { document?: unknown }).document = previousDocument;
  (globalThis as { window?: unknown }).window = previousWindow;
});

describe("jumpToSection", () => {
  it("ignores missing targets", () => {
    const event = { preventDefault() { throw new Error("should not prevent"); } };
    jumpToSection(event as never, "missing");
    expect(scrolled).toEqual([]);
  });

  it("smooth-scrolls and updates the hash", () => {
    let prevented = false;
    jumpToSection(
      {
        preventDefault() {
          prevented = true;
        },
      } as never,
      "logs",
    );
    expect(prevented).toBe(true);
    expect(scrolled).toEqual(["logs"]);
    expect(hashes).toEqual(["#logs"]);
  });
});
