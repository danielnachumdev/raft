import { describe, expect, it } from "vitest";
import {
  purgeConfirmMessage,
  purgeFailureMessage,
  purgeStartedMessage,
  purgeSuccessMessage,
} from "../../../src/features/settings/purgeMessages.ts";

describe("purgeStartedMessage", () => {
  it("signals background start without reclaim details", () => {
    const msg = purgeStartedMessage();
    expect(msg).toMatch(/started/i);
    expect(msg).toMatch(/background/i);
  });
});

describe("purgeSuccessMessage", () => {
  it("reports reclaim when Docker returns a size", () => {
    expect(purgeSuccessMessage("1.2GB")).toBe("Purge finished — reclaimed 1.2GB.");
  });

  it("handles empty reclaim summaries", () => {
    expect(purgeSuccessMessage("0B")).toBe("Purge finished — nothing to reclaim (0B).");
    expect(purgeSuccessMessage("-")).toBe("Purge finished — nothing to reclaim (0B).");
    expect(purgeSuccessMessage("")).toBe("Purge finished — nothing to reclaim (0B).");
  });
});

describe("purgeFailureMessage", () => {
  it("returns a generic failure without backend detail", () => {
    expect(purgeFailureMessage("docker daemon unreachable")).toBe("Purge failed. Try again later.");
  });
});

describe("purgeConfirmMessage", () => {
  it("omits reclaim size when preview is unknown", () => {
    const msg = purgeConfirmMessage();
    expect(msg).toMatch(/Volumes \(App data\) are not touched/);
    expect(msg).not.toMatch(/can be freed/);
  });

  it("includes reclaim size from purge preview", () => {
    expect(purgeConfirmMessage("1.2GB")).toMatch(/About 1\.2GB can be freed/);
  });
});
