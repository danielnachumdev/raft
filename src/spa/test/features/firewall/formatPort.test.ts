import { describe, expect, it } from "vitest";
import { formatFirewallPort } from "../../../src/features/firewall/firewallApi.ts";

describe("firewall port display", () => {
  it("formats any and numeric ports", () => {
    expect(formatFirewallPort("any")).toBe("any");
    expect(formatFirewallPort(0)).toBe("any");
    expect(formatFirewallPort(443)).toBe("443");
  });
});
