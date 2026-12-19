import { describe, expect, it } from "vitest";
import {
  liveClockRunning,
  livePollPlan,
} from "../../../src/features/trends/chart/liveClock.ts";

describe("liveClockRunning", () => {
  it("ticks only for rolling windows on screen", () => {
    expect(liveClockRunning(true, true)).toBe(true);
    expect(liveClockRunning(true, false)).toBe(false);
    expect(liveClockRunning(false, true)).toBe(false);
    expect(liveClockRunning(false, false)).toBe(false);
  });
});

describe("livePollPlan", () => {
  const idle = { busy: false, live: true, visible: true, resumed: false };

  it("polls on the interval when live, idle and visible", () => {
    expect(livePollPlan(idle)).toEqual({ run: true, pollNow: false });
  });

  it("pauses while off-screen, busy or fixed-range", () => {
    for (const patch of [{ visible: false }, { busy: true }, { live: false }]) {
      expect(livePollPlan({ ...idle, ...patch, resumed: true })).toEqual({ run: false, pollNow: false });
    }
  });

  it("polls immediately when scrolling back in", () => {
    expect(livePollPlan({ ...idle, resumed: true })).toEqual({ run: true, pollNow: true });
  });
});
