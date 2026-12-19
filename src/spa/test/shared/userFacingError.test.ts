import { afterEach, describe, expect, it, vi } from "vitest";
import { userFacingError } from "../../src/shared/userFacingError.ts";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("userFacingError", () => {
  it("logs Error instances and always returns the fallback", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const err = new Error("backend detail");
    expect(userFacingError(err, "Could not load.")).toBe("Could not load.");
    expect(spy).toHaveBeenCalledWith(err);
  });

  it("skips logging for non-Error values", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(userFacingError("boom", "Try again.")).toBe("Try again.");
    expect(spy).not.toHaveBeenCalled();
  });
});
