import { afterEach, describe, expect, it } from "vitest";
import { Route, Routes } from "react-router-dom";
import { screen } from "@testing-library/react";
import { ServicePage } from "../../../src/features/service/ServicePage.tsx";
import { renderUi } from "../../helpers/render.tsx";
import { jsonResponse } from "../../helpers/jsonFetch.ts";
import { installSpaFetch, spaPath } from "../../helpers/spaFetch.ts";
import { statusRow } from "../../helpers/statusRow.ts";

let restore: (() => void) | undefined;

afterEach(() => {
  restore?.();
  restore = undefined;
});

function ServiceRoute() {
  return (
    <Routes>
      <Route path="/service/:service" element={<ServicePage />} />
    </Routes>
  );
}

describe("Service HTTP requests", () => {
  it("shows the request table for a host-routed app", async () => {
    restore = installSpaFetch((url) => {
      const path = spaPath(url);
      if (path === "/api/service/demo-api") {
        return jsonResponse({
          host: { hostname: "demo-host" },
          container: {
            service: "demo-api",
            role: "app",
            app: "demo-api",
            group: "demo",
            status: "exited",
            uptime_seconds: null,
            cpu_percent: null,
            memory: { used_bytes: null, limit_bytes: null, used_percent: null },
            allocated: {
              cpus_limit: "",
              memory_limit: "",
              cpus_reservation: "",
              memory_reservation: "",
            },
            network: { rx_bytes: null, tx_bytes: null },
            block_io: { read_bytes: null, write_bytes: null },
            pids: null,
          },
          presentation: statusRow({
            service: "demo-api",
            external_urls: ["https://demo.example.com"],
            status: "exited",
          }),
        });
      }
      if (path.includes("/http-requests")) {
        return jsonResponse({
          service: "demo-api",
          eligible: true,
          reason: null,
          scaled_to_zero: false,
          limit: 100,
          privacy: {
            query_strings: "stripped",
            cookies_authorization_bodies: "omitted",
            path_max: 200,
            user_agent_max: 80,
          },
          requests: [
            {
              ts: "2026-10-04T12:00:00.000Z",
              method: "GET",
              path: "/health",
              status: 200,
              duration_ms: 12,
              client_ip: "192.0.2.10",
              host: "demo.example.com",
              user_agent: "demo-agent",
            },
          ],
        });
      }
      return null;
    }).restore;
    renderUi(<ServiceRoute />, { route: "/service/demo-api" });
    expect(await screen.findByRole("heading", { name: "HTTP requests" })).toBeTruthy();
    expect(await screen.findByText("/health")).toBeTruthy();
  });
});
