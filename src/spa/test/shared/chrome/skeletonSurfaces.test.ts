import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../../..");

function src(rel: string): string {
  return readFileSync(join(root, "src", rel), "utf8");
}

describe("skeleton cold-load surfaces", () => {
  it("uses plot skeleton for chart cold load (home + service graphs)", () => {
    const overlay = src("features/trends/chart/ChartLoadingOverlay.tsx");
    expect(overlay).toMatch(/ChartPlotSkeleton/);
    expect(overlay).not.toMatch(/is-cold/);
  });

  it("skeletons notifications, inbox, events, firewall, settings", () => {
    expect(src("features/notifications/NotificationsSettingsPage.tsx")).toMatch(/ItemPanelSkeleton|showSkeleton/);
    expect(src("features/inbox/InboxPage.tsx")).toMatch(/ItemPanelSkeleton|showSkeleton/);
    expect(src("features/events/EventsPage.tsx")).toMatch(/ItemListSkeleton|showSkeleton/);
    expect(src("features/firewall/FirewallSettingsPage.tsx")).toMatch(/StatusTableSkeleton|FIREWALL_TABLE/);
    expect(src("features/settings/SettingsPage.tsx")).toMatch(/SettingsFormSkeleton|showSkeleton/);
  });

  it("skeletons service page, HTTP inspection, and definition", () => {
    expect(src("features/service/ServicePage.tsx")).toMatch(/ServicePageSkeleton|showSkeleton/);
    expect(src("features/service/httpRequests/ServiceHttpRequests.tsx")).toMatch(/StatusTableSkeleton|HTTP_REQUESTS_TABLE/);
    expect(src("features/service/ServiceDefinition.tsx")).toMatch(/SkeletonBone|showSkeleton/);
  });
});
