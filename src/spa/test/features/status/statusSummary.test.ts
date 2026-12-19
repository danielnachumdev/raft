import { describe, expect, it } from "vitest";
import type { StatusRow } from "../../../src/shared/api/index.ts";
import { summarizeStatus } from "../../../src/features/status/model/statusSummary.ts";

function row(name: string, status: string): StatusRow {
  return {
    service: name,
    name,
    role: "app",
    group: "-",
    status,
    cpu: "-",
    memory: "-",
    started: "-",
    uptime: "-",
    external_urls: [],
  };
}

describe("summarizeStatus", () => {
  it("buckets rows by status tone", () => {
    const summary = summarizeStatus([
      row("demo-api", "running"),
      row("demo-web", "running"),
      row("demo-worker", "exited"),
      row("demo-batch", "scaled-to-zero"),
      row("demo-cron", "starting"),
      row("demo-cutover", "redeploying"),
      row("demo-new", "created"),
    ]);
    expect(summary.total).toBe(7);
    expect(summary.running).toBe(2);
    expect(summary.idle).toBe(1);
    expect(summary.attention).toBe(2);
    expect(summary.attentionNames).toEqual(["demo-worker", "demo-cron"]);
  });

  it("excludes redeploying from Needs attention despite warn tone", () => {
    const summary = summarizeStatus([
      row("demo-web", "redeploying"),
      row("demo-db", "unhealthy"),
    ]);
    expect(summary.attention).toBe(1);
    expect(summary.attentionNames).toEqual(["demo-db"]);
  });

  it("handles an empty stack", () => {
    const summary = summarizeStatus([]);
    expect(summary.total).toBe(0);
    expect(summary.attentionNames).toEqual([]);
  });
});
