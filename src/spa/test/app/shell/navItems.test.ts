import { describe, expect, it } from "vitest";
import {
  ADD_SERVICE_NAV,
  anySettingsAllowed,
  firstSettingsPath,
  isNavActive,
  isSettingsPath,
  navAllowed,
  SETTINGS_NAV,
  SETTINGS_SECTIONS,
  TOPBAR_NAV,
} from "../../../src/app/navItems.ts";

const item = (id: string) => {
  const found = [...TOPBAR_NAV, ...SETTINGS_SECTIONS].find((n) => n.id === id);
  expect(found, id).toBeTruthy();
  if (found === undefined) {
    throw new Error(`missing nav item ${id}`);
  }
  return found;
};

describe("isNavActive", () => {
  it("highlights the Settings gear on every settings hub route", () => {
    expect(isNavActive("/settings", SETTINGS_NAV)).toBe(true);
    expect(isNavActive("/settings/", SETTINGS_NAV)).toBe(true);
    for (const sub of [
      "/settings/alerts",
      "/settings/notifications",
      "/settings/edge-access",
      "/settings/rbac",
    ]) {
      expect(isNavActive(sub, SETTINGS_NAV), sub).toBe(true);
    }
  });

  it("keeps exactly one settings section active per hub route", () => {
    for (const path of [
      "/settings",
      "/settings/alerts",
      "/settings/notifications",
      "/settings/edge-access",
      "/settings/rbac",
    ]) {
      const active = SETTINGS_SECTIONS.filter((n) => isNavActive(path, n));
      expect(active.length, path).toBe(1);
      expect(active[0].to).toBe(path === "/settings" ? "/settings" : path);
    }
  });

  it("maps service and deploy pages to their parent destinations", () => {
    expect(isNavActive("/service/shop-demo-api", item("nav-status"))).toBe(true);
    expect(isNavActive("/events", item("nav-status"))).toBe(false);
    expect(isNavActive("/deploy", ADD_SERVICE_NAV)).toBe(true);
    expect(isNavActive("/add-service", ADD_SERVICE_NAV)).toBe(true);
  });
});

describe("isSettingsPath", () => {
  it("matches the settings hub and no other routes", () => {
    expect(isSettingsPath("/settings")).toBe(true);
    expect(isSettingsPath("/settings/alerts")).toBe(true);
    expect(isSettingsPath("/events")).toBe(false);
    expect(isSettingsPath("/")).toBe(false);
  });
});

describe("navAllowed", () => {
  it("shows ungated items and checks the permission otherwise", () => {
    const deny = () => false;
    expect(navAllowed(item("nav-status"), deny)).toBe(true);
    expect(navAllowed(item("nav-rbac"), deny)).toBe(false);
    expect(navAllowed(item("nav-settings-general"), (p) => p === "settings:read")).toBe(true);
  });
});

describe("settings hub helpers", () => {
  it("picks the first allowed settings section for the gear target", () => {
    expect(firstSettingsPath(() => false)).toBe("/settings");
    expect(firstSettingsPath((p) => p === "firewall:read")).toBe("/settings/edge-access");
    expect(anySettingsAllowed(() => false)).toBe(false);
    expect(anySettingsAllowed((p) => p === "alerts:read")).toBe(true);
  });
});
