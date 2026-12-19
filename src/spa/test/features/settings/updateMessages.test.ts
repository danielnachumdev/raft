import { describe, expect, it } from "vitest";
import {
  updateConfirmMessage,
  updateFailureMessage,
  updateSuccessMessage,
} from "../../../src/features/settings/updateMessages.ts";

describe("updateConfirmMessage", () => {
  it("names the version transition without CLI paths", () => {
    const msg = updateConfirmMessage("0.10.0", "0.11.0");
    expect(msg).toMatch(/0\.10\.0/);
    expect(msg).toMatch(/0\.11\.0/);
    expect(msg).not.toMatch(/raft update/);
    expect(msg).not.toMatch(/install\.sh/);
  });
});

describe("updateSuccessMessage", () => {
  it("reports already current with version line", () => {
    expect(updateSuccessMessage({
        alreadyCurrent: true,
        beforeLine: "raft 0.11.0",
        afterLine: "raft 0.11.0",
      })).toBe("Already up to date (raft 0.11.0).");
  });

  it("reports transition lines", () => {
    expect(updateSuccessMessage({
        alreadyCurrent: false,
        beforeLine: "raft 0.10.0",
        afterLine: "raft 0.11.0",
      })).toBe("Updated: raft 0.10.0 → raft 0.11.0");
  });
});

describe("updateFailureMessage", () => {
  it("returns a generic failure without backend detail", () => {
    expect(updateFailureMessage("outbound HTTPS blocked")).toBe("Update failed. Try again later.");
  });

  it("does not surface proxy or CLI how-to", () => {
    const msg = updateFailureMessage("Failed to fetch");
    expect(msg).toMatch(/Update failed/i);
    expect(msg).not.toMatch(/raft update/);
    expect(msg).not.toMatch(/host log/);
  });
});
