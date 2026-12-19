import { describe, expect, it } from "vitest";
import { graphExportItems } from "../../../../src/features/trends/dashboard/ui/graphExportItems.ts";

describe("graphExportItems", () => {
  it("lists CSV only when PNG capture is unavailable", () => {
    const items = graphExportItems({ onCsv: () => undefined });
    expect(items.map((i) => i.id)).toEqual(["csv"]);
    expect(items[0]?.label).toBe("CSV");
  });

  it("lists CSV and PNG when capture is available", () => {
    const items = graphExportItems({
      onCsv: () => undefined,
      onPng: () => undefined,
    });
    expect(items.map((i) => i.id)).toEqual(["csv", "png"]);
    expect(items[1]?.label).toBe("PNG");
  });

  it("disables PNG and shows busy label while exporting", () => {
    const items = graphExportItems({
      onCsv: () => undefined,
      onPng: () => undefined,
      pngBusy: true,
    });
    const png = items.find((i) => i.id === "png");
    expect(png?.label).toBe("Exporting…");
    expect(png?.disabled).toBe(true);
    png?.onSelect();
  });

  it("invokes PNG capture when idle", () => {
    let png = 0;
    const items = graphExportItems({
      onCsv: () => undefined,
      onPng: () => {
        png += 1;
      },
    });
    items.find((i) => i.id === "png")?.onSelect();
    expect(png).toBe(1);
  });
});
