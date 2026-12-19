import { describe, expect, it } from "vitest";
import { formatFirewallPort } from "../../../src/features/firewall/firewallApi.ts";

describe("inspection firewall client helpers", () => {
  it("formats draft ports for display", () => {
    expect(formatFirewallPort(443)).toBe("443");
    expect(formatFirewallPort("any")).toBe("any");
    expect(formatFirewallPort(0)).toBe("any");
  });
});
