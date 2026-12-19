import { describe, expect, it } from "vitest";
import {
  EVENT_KIND_GROUPS,
  eventTone,
  formatClock,
  formatFull,
  groupEventsByDay,
} from "../../../src/features/events/eventsView.ts";

const row = (ts: string, kind = "deploy.apply") => ({ ts, kind, summary: kind });

describe("eventTone", () => {
  it("maps known kinds and defaults to neutral", () => {
    expect(eventTone("alert.fired")).toBe("bad");
    expect(eventTone("alert.resolved")).toBe("ok");
    expect(eventTone("service.down")).toBe("warn");
    expect(eventTone("scale.wake")).toBe("idle");
    expect(eventTone("firewall.apply")).toBe("neutral");
  });

  it("lists every toned kind in a filter group", () => {
    const listed = new Set(EVENT_KIND_GROUPS.flatMap((g) => g.kinds));
    for (const kind of ["alert.fired", "scale.idle_stop", "stack.purge"]) {
      expect(listed.has(kind), kind).toBeTruthy();
    }
  });
});

describe("groupEventsByDay", () => {
  const now = new Date(2026, 9, 19, 15, 0, 0).getTime();

  it("buckets newest-first under Today / Yesterday / date", () => {
    const groups = groupEventsByDay(
      [
        row(new Date(2026, 9, 17, 9).toISOString()),
        row(new Date(2026, 9, 19, 8).toISOString()),
        row(new Date(2026, 9, 18, 22).toISOString()),
        row(new Date(2026, 9, 19, 14).toISOString(), "stack.purge"),
      ],
      now,
    );
    expect(groups.map((g) => [g.label === "Today" || g.label === "Yesterday" ? g.label : "date", g.rows.length])).toEqual([
        ["Today", 2],
        ["Yesterday", 1],
        ["date", 1],
      ]);
    expect(groups[0].rows[0].kind).toBe("stack.purge");
  });

  it("keeps unparseable timestamps in their own bucket", () => {
    const groups = groupEventsByDay([row("not-a-date")], now);
    expect(groups[0].label).toBe("Unknown date");
  });
});

describe("formatClock / formatFull", () => {
  it("pass through unparseable input", () => {
    expect(formatClock("nope")).toBe("nope");
    expect(formatFull("nope")).toBe("nope");
  });

  it("format parseable timestamps", () => {
    expect(formatClock("2026-10-19T12:34:56Z")).toMatch(/\d{2}.\d{2}.\d{2}/);
    expect(formatFull("2026-10-19T12:34:56Z").length > 0).toBeTruthy();
  });
});
