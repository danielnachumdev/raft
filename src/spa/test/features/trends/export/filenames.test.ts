import { describe, expect, it } from "vitest";
import { graphExportBasename } from "../../../../src/features/trends/export/filenames.ts";

describe("graphExportBasename", () => {
  it("slugs titles without hostnames or spaces", () => {
    expect(graphExportBasename("CPU")).toBe("raft-trends-cpu");
    expect(graphExportBasename("Request rate")).toBe("raft-trends-request-rate");
    expect(graphExportBasename("  ")).toBe("raft-trends-graph");
  });
});
