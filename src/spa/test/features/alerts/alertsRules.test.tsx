import { afterEach, describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AlertsSettingsPage } from "../../../src/features/alerts/AlertsSettingsPage.tsx";
import { renderUi } from "../../helpers/render.tsx";
import { jsonResponse } from "../../helpers/jsonFetch.ts";
import { installSpaFetch, spaPath } from "../../helpers/spaFetch.ts";

let restore: (() => void) | undefined;

afterEach(() => {
  restore?.();
  restore = undefined;
});

const rule = {
  id: "cpu-high",
  name: "CPU high",
  enabled: true,
  severity: "warn",
  description: "Demo CPU",
  for: "5m",
  cooldown: "10m",
  repeatEvery: "1h",
  notifyOnRecovery: true,
  noData: "ok",
  channelIds: [],
  condition: {
    signal: "metrics.resource",
    select: { service: "demo-api" },
    kind: "threshold",
    params: { metric: "cpu_percent", op: ">", value: 90 },
  },
};

describe("Alerts rules list", () => {
  it("shows a rule and opens the syntax guide", async () => {
    const user = userEvent.setup();
    restore = installSpaFetch((url) => {
      if (spaPath(url) === "/api/alerts/rules") {
        return jsonResponse({ version: 1, rules: [rule] });
      }
      return null;
    }).restore;
    renderUi(<AlertsSettingsPage />, { route: "/settings/alerts" });
    expect(await screen.findByText("CPU high")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Syntax" }));
    expect(await screen.findByRole("dialog", { name: "Alert rule syntax" })).toBeTruthy();
  });
});
