import { describe, expect, it } from "vitest";
import {
  asyncRedeployTimeoutMessage,
  dashboardRedeployTimeoutMessage,
  isAsyncDashboardRedeploy,
  isAsyncRedeploy,
  isDashboardService,
  waitForDashboardReconnect,
} from "../../../src/features/service/dashboardRedeploy.ts";

describe("dashboardRedeploy", () => {
  it("detects dashboard compose id and alias", () => {
    expect(isDashboardService("raft-dashboard")).toBe(true);
    expect(isDashboardService("dashboard")).toBe(true);
    expect(isDashboardService("demo-api")).toBe(false);
  });

  it("requires started flag for async redeploy", () => {
    expect(isAsyncRedeploy("redeploy", {
        ok: true,
        action: "redeploy",
        service: "demo-api",
        started: true,
      })).toBe(true);
    expect(isAsyncRedeploy("redeploy", {
        ok: true,
        action: "redeploy",
        service: "demo-api",
      })).toBe(false);
    expect(isAsyncDashboardRedeploy("raft-dashboard", "redeploy", {
        ok: true,
        action: "redeploy",
        service: "raft-dashboard",
        started: true,
      })).toBe(true);
    expect(isAsyncDashboardRedeploy("demo-api", "redeploy", {
        ok: true,
        action: "redeploy",
        service: "demo-api",
        started: true,
      })).toBe(false);
  });

  it("timeout message includes service name for apps", () => {
    expect(asyncRedeployTimeoutMessage("demo-api")).toMatch(/demo-api/);
    expect(asyncRedeployTimeoutMessage("dashboard")).toMatch(/Events/);
  });

  it("polls until healthy", async () => {
    let probes = 0;
    const outcome = await waitForDashboardReconnect({
      timeoutMs: 10_000,
      intervalMs: 1,
      sleep: async () => undefined,
      now: () => 0,
      probe: async () => {
        probes += 1;
        return probes >= 2;
      },
    });
    expect(outcome).toBe("ok");
    expect(probes).toBe(2);
  });

  it("times out when never healthy", async () => {
    let t = 0;
    const outcome = await waitForDashboardReconnect({
      timeoutMs: 5,
      intervalMs: 1,
      sleep: async () => undefined,
      now: () => {
        const cur = t;
        t += 3;
        return cur;
      },
      probe: async () => false,
    });
    expect(outcome).toBe("timeout");
  });

  it("keeps polling when probe throws", async () => {
    let t = 0;
    let probes = 0;
    const outcome = await waitForDashboardReconnect({
      timeoutMs: 5,
      intervalMs: 1,
      sleep: async () => undefined,
      now: () => {
        const cur = t;
        t += 3;
        return cur;
      },
      probe: async () => {
        probes += 1;
        throw new Error("network");
      },
    });
    expect(outcome).toBe("timeout");
    expect(probes >= 1).toBeTruthy();
  });

  it("timeout message points at Events without CLI how-to", () => {
    const msg = dashboardRedeployTimeoutMessage();
    expect(msg).toMatch(/Events/);
    expect(msg).not.toMatch(/raft /);
  });
});
