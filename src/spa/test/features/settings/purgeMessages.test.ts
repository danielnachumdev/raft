import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  purgeConfirmMessage,
  purgeFailureMessage,
  purgeStartedMessage,
  purgeSuccessMessage,
} from "../../../src/features/settings/purgeMessages.ts";

describe("purgeStartedMessage", () => {
  it("signals background start without reclaim details", () => {
    const msg = purgeStartedMessage();
    assert.match(msg, /started/i);
    assert.match(msg, /background/i);
  });
});

describe("purgeSuccessMessage", () => {
  it("reports reclaim when Docker returns a size", () => {
    assert.equal(
      purgeSuccessMessage("1.2GB"),
      "Purge finished — reclaimed 1.2GB.",
    );
  });

  it("handles empty reclaim summaries", () => {
    assert.equal(
      purgeSuccessMessage("0B"),
      "Purge finished — nothing to reclaim (0B).",
    );
    assert.equal(
      purgeSuccessMessage("-"),
      "Purge finished — nothing to reclaim (0B).",
    );
    assert.equal(
      purgeSuccessMessage(""),
      "Purge finished — nothing to reclaim (0B).",
    );
  });
});

describe("purgeFailureMessage", () => {
  it("returns a generic failure without backend detail", () => {
    assert.equal(
      purgeFailureMessage("docker daemon unreachable"),
      "Purge failed. Try again later.",
    );
  });
});

describe("purgeConfirmMessage", () => {
  it("omits reclaim size when preview is unknown", () => {
    const msg = purgeConfirmMessage();
    assert.match(msg, /Volumes \(App data\) are not touched/);
    assert.doesNotMatch(msg, /can be freed/);
  });

  it("includes reclaim size from purge preview", () => {
    assert.match(purgeConfirmMessage("1.2GB"), /About 1\.2GB can be freed/);
  });
});
