import { afterEach, describe, expect, it } from "vitest";
import {
  captureElementPng,
  dataUrlToBlob,
  GRAPH_PNG_PIXEL_RATIO,
} from "../../../../src/features/trends/export/capturePng.ts";

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe("captureElementPng", () => {
  it("uses the injectable capture at the default high DPI ratio", async () => {
    const seen: { ratio: number } = { ratio: 0 };
    const node = { tagName: "ARTICLE" } as HTMLElement;
    const dataUrl = await captureElementPng(node, {
      capture: async (_el, pixelRatio) => {
        seen.ratio = pixelRatio;
        return "data:image/png;base64,AAA";
      },
    });
    expect(seen.ratio).toBe(GRAPH_PNG_PIXEL_RATIO);
    expect(dataUrl).toBe("data:image/png;base64,AAA");
  });

  it("honors an explicit pixelRatio", async () => {
    let ratio = 0;
    await captureElementPng({} as HTMLElement, {
      pixelRatio: 2,
      capture: async (_el, pixelRatio) => {
        ratio = pixelRatio;
        return "data:image/png;base64,BBB";
      },
    });
    expect(ratio).toBe(2);
  });
});

describe("dataUrlToBlob", () => {
  it("fetches the data URL into a blob", async () => {
    globalThis.fetch = (async () =>
      new Response("png-bytes", {
        headers: { "Content-Type": "image/png" },
      })) as typeof fetch;
    const blob = await dataUrlToBlob("data:image/png;base64,QQ==");
    expect(await blob.text()).toBe("png-bytes");
  });
});
