import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resolveToastActions } from "../../../src/shared/chrome/toast/actions.ts";
import { toast } from "../../../src/shared/chrome/toast/api.ts";
import {
  getToasts,
  subscribeToasts,
} from "../../../src/shared/chrome/toast/store.ts";
import { TOAST_DURATION_MS } from "../../../src/shared/chrome/toast/types.ts";

beforeEach(() => {
  vi.useFakeTimers();
  toast.clear();
});

afterEach(() => {
  toast.clear();
  vi.useRealTimers();
});

describe("resolveToastActions", () => {
  it("prefers explicit actions, then a href/label pair", () => {
    expect(
      resolveToastActions({
        actions: [{ href: "/events", label: "Events" }],
        href: "/inbox",
        linkLabel: "Inbox",
      }),
    ).toEqual([{ href: "/events", label: "Events" }]);
    expect(
      resolveToastActions({ href: "/service/demo-api", linkLabel: "View" }),
    ).toEqual([{ href: "/service/demo-api", label: "View" }]);
    expect(resolveToastActions({ href: "/x" })).toEqual([]);
  });
});

describe("toast store", () => {
  it("enqueues typed toasts and notifies subscribers", () => {
    const seen: number[] = [];
    const stop = subscribeToasts(() => seen.push(getToasts().length));
    const id = toast.good("Saved.");
    expect(getToasts()).toEqual([
      expect.objectContaining({
        id,
        type: "good",
        message: "Saved.",
        durationMs: TOAST_DURATION_MS.good,
      }),
    ]);
    expect(seen).toEqual([1]);
    stop();
    toast.bad("Nope.");
    expect(seen).toEqual([1]);
  });

  it("accepts option objects, links, and custom durations", () => {
    toast.show({
      type: "warning",
      message: "Check disk",
      href: "/settings",
      linkLabel: "Settings",
      durationMs: 1000,
    });
    toast.regular({
      message: "Queued",
      actions: [{ href: "/events", label: "Events" }],
    });
    const [first, second] = getToasts();
    expect(first?.href).toBe("/settings");
    expect(first?.durationMs).toBe(1000);
    expect(second?.actions).toEqual([{ href: "/events", label: "Events" }]);
  });

  it("caps the queue and auto-dismisses by duration", () => {
    for (let i = 0; i < 6; i += 1) toast.regular(`msg-${i}`, 5000);
    expect(getToasts().map((t) => t.message)).toEqual([
      "msg-1",
      "msg-2",
      "msg-3",
      "msg-4",
      "msg-5",
    ]);
    vi.advanceTimersByTime(5000);
    expect(getToasts()).toEqual([]);
  });

  it("keeps sticky toasts until dismiss", () => {
    const id = toast.warning("Hold", 0);
    vi.advanceTimersByTime(60_000);
    expect(getToasts()).toHaveLength(1);
    toast.dismiss(id);
    toast.dismiss("missing");
    expect(getToasts()).toEqual([]);
  });

  it("show() defaults to regular", () => {
    toast.show("hello");
    expect(getToasts()[0]?.type).toBe("regular");
  });
});
