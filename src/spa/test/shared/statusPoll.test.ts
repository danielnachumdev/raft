import { describe, expect, it } from "vitest";
import { STATUS_POLL_MS } from "../../src/shared/api/index.ts";

describe("STATUS_POLL_MS", () => {
  it("keeps out-of-band apply lag within a few seconds", () => {
    expect(STATUS_POLL_MS).toBe(5000);
    expect(STATUS_POLL_MS <= 10000).toBeTruthy();
  });
});
