import { describe, expect, it } from "vitest";
import {
  allows,
  permissionMatches,
  WILDCARD_READ,
  WILDCARD_WRITE,
} from "../../../src/features/rbac/permissions.ts";

describe("permissionMatches", () => {
  it("matches exact codes and read/write wildcards", () => {
    expect(permissionMatches("status:read", "status:read")).toBe(true);
    expect(permissionMatches(WILDCARD_READ, "logs:read")).toBe(true);
    expect(permissionMatches(WILDCARD_WRITE, "alerts:write")).toBe(true);
    expect(permissionMatches(WILDCARD_READ, "logs:write")).toBe(false);
    expect(permissionMatches("status:read", "logs:read")).toBe(false);
  });
});

describe("allows", () => {
  it("accepts any matching granted code", () => {
    expect(allows(["status:read", "logs:read"], "logs:read")).toBe(true);
    expect(allows([WILDCARD_WRITE], "firewall:write")).toBe(true);
    expect(allows(["status:read"], "status:write")).toBe(false);
  });
});
