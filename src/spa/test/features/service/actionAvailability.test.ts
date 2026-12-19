import { describe, expect, it } from "vitest";
import { actionAvailability } from "../../../src/features/service/actionAvailability.ts";

describe("actionAvailability", () => {
  it("disables up for a running service", () => {
    const a = actionAvailability("running");
    expect(a.up.enabled).toBe(false);
    expect(a.down.enabled).toBe(true);
    expect(a.redeploy.enabled).toBe(true);
  });

  it("disables down for stopped services", () => {
    for (const status of [
      "exited",
      "Not running",
      "manual-stop",
      "dead",
      "created",
    ]) {
      const a = actionAvailability(status);
      expect(a.down.enabled, status).toBe(false);
      expect(a.up.enabled, status).toBe(true);
    }
  });

  it("keeps everything enabled for transitional or unknown states", () => {
    for (const status of ["scaled-to-zero", "restarting", "unknown", "", null]) {
      const a = actionAvailability(status);
      expect(a.up.enabled, String(status)).toBe(true);
      expect(a.down.enabled, String(status)).toBe(true);
    }
  });
});
