import { describe, expect, it } from "vitest";
import { statusTone } from "../../../src/features/status/model/statusTone.ts";

describe("statusTone", () => {
  it("maps redeploying to warn (yellow chip)", () => {
    expect(statusTone("redeploying")).toBe("warn");
    expect(statusTone("Redeploying")).toBe("warn");
  });

  it("keeps known intentional idle tones", () => {
    expect(statusTone("scaled-to-zero")).toBe("idle");
    expect(statusTone("manual-stop")).toBe("idle");
  });
});
