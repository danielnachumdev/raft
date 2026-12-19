/** Default JSON responses for SPA page tests. */

import { jsonResponse } from "./jsonFetch.ts";
import {
  BOOTSTRAP_SESSION,
  demoInbox,
  demoMetrics,
  demoRbac,
  demoSettingsPayload,
  demoStatus,
} from "./spaPayloads.ts";
import { statusRow } from "./statusRow.ts";
export function spaPath(url: string): string {
  return new URL(url, "http://127.0.0.1").pathname;
}

export type SpaFetchStore = {
  inbox: ReturnType<typeof demoInbox>;
  settings: ReturnType<typeof demoSettingsPayload>;
  rbac: ReturnType<typeof demoRbac>;
};

export function defaultSpaResponse(
  url: string,
  init: RequestInit | undefined,
  store: SpaFetchStore,
): Response {
  const path = spaPath(url);
  const method = (init?.method ?? "GET").toUpperCase();
  if (path === "/api/dashboard/session") return jsonResponse(BOOTSTRAP_SESSION);
  if (path === "/api/status") return jsonResponse(demoStatus());
  if (path === "/api/inbox/summary") {
    return jsonResponse({
      unreadCount: store.inbox.unreadCount,
      badge: store.inbox.badge,
      badgeSemantics: store.inbox.badgeSemantics,
      totalCount: store.inbox.items.length,
    });
  }
  if (path === "/api/inbox") return jsonResponse(store.inbox);
  if (path === "/api/inbox/mark-all-read" && method === "POST") {
    store.inbox = {
      ...store.inbox,
      unreadCount: 0,
      badge: null,
      items: store.inbox.items.map((item) => ({ ...item, unread: false })),
    };
    return jsonResponse(store.inbox);
  }
  if (path.startsWith("/api/inbox/items/") && method === "POST") {
    const unread = path.endsWith("/unread");
    const dismiss = path.endsWith("/dismiss");
    store.inbox = {
      ...store.inbox,
      unreadCount: unread ? 1 : 0,
      badge: unread ? "1" : null,
      items: dismiss
        ? []
        : store.inbox.items.map((item) => ({ ...item, unread })),
    };
    return jsonResponse(store.inbox);
  }
  if (path === "/api/settings") {
    if (method === "PUT") return jsonResponse(store.settings);
    return jsonResponse(store.settings);
  }
  if (path === "/api/settings/yaml" && method === "PUT") {
    return jsonResponse(store.settings);
  }
  if (path === "/api/settings/yaml/encode" && method === "POST") {
    return jsonResponse({
      yaml: store.settings.yaml,
      document: store.settings.document,
      sections: store.settings.sections,
    });
  }
  if (path === "/api/settings/yaml/decode" && method === "POST") {
    return jsonResponse({
      document: store.settings.document,
      sections: store.settings.sections,
    });
  }
  if (path === "/api/update/status") {
    return jsonResponse({
      current: "0.0.0",
      currentLine: "raft 0.0.0",
      latestTag: "v0.0.0",
      latestVersion: "0.0.0",
      updateAvailable: false,
      releaseUrl: null,
      state: "up_to_date",
      message: "raft is up to date.",
      canApply: false,
    });
  }
  if (path === "/api/purge") {
    return jsonResponse({
      ok: true,
      action: "purge_preview",
      reclaimable_bytes: 1024,
      reclaimable_human: "1.0 KiB",
      images_size_bytes: 2048,
      images_reclaimable_bytes: 512,
      images_reclaimable_human: "512 B",
      builder_size_bytes: 512,
      builder_reclaimable_bytes: 512,
      builder_reclaimable_human: "512 B",
    });
  }
  if (path === "/api/rbac") {
    if (method === "PUT") return jsonResponse({ document: store.rbac });
    return jsonResponse(store.rbac);
  }
  if (path === "/api/rbac/catalog") {
    return jsonResponse({ permissions: ["status:read", "settings:read"] });
  }
  if (path === "/api/rbac/yaml/encode" && method === "POST") {
    return jsonResponse({ yaml: "version: 1\n", document: store.rbac });
  }
  if (path === "/api/rbac/yaml/decode" && method === "POST") {
    return jsonResponse({ document: store.rbac });
  }
  if (path === "/api/firewall") {
    if (method === "PUT") return jsonResponse({ version: 1, rules: [] });
    return jsonResponse({ version: 1, rules: [] });
  }
  if (path === "/api/firewall/services") {
    return jsonResponse({ services: [{ name: "demo-api", label: "demo-api" }] });
  }
  if (path === "/api/firewall/recommendations") {
    return jsonResponse({ recommendations: [] });
  }
  if (path === "/api/firewall/export") {
    return jsonResponse({ version: 1, rules: [] });
  }
  if (path === "/api/notifications/strategies") {
    return jsonResponse({
      strategies: [
        {
          type_id: "webhook",
          label: "Webhook",
          fields: [
            {
              key: "url",
              label: "URL",
              kind: "url",
              required: true,
              placeholder: "https://hooks.example.com/demo",
            },
          ],
        },
      ],
    });
  }
  if (path === "/api/notifications/channels") {
    return jsonResponse({ enabled: true, channels: [] });
  }
  if (path === "/api/notifications/delivery") {
    return jsonResponse({
      channels: ["inbox", "push"],
      surfaces: [{ id: "alerts", label: "Alerts", group: "event" }],
      matrix: { alerts: { inbox: true, push: false } },
    });
  }
  if (path === "/api/notifications/push/subscriptions") {
    return jsonResponse({ subscriptions: [] });
  }
  if (path === "/api/events") {
    return jsonResponse({
      from: "2026-10-03T12:00:00.000Z",
      to: "2026-10-04T12:00:00.000Z",
      hours: 24,
      count: 0,
      events: [],
    });
  }
  if (path === "/api/alerts/rules") return jsonResponse({ version: 1, rules: [] });
  if (path === "/api/alerts/catalog") {
    return jsonResponse({
      sources: [],
      kinds: [],
      severities: ["warn"],
      noData: ["ok"],
      limits: { maxRules: 20, maxLeaves: 8, maxDepth: 3 },
    });
  }
  if (path === "/api/alerts/status") {
    return jsonResponse({
      enabled: true,
      intervalSeconds: 30,
      notificationsEnabled: true,
      stale: false,
      lastEvaluation: null,
      documentError: null,
      rules: {},
      instances: [],
    });
  }
  if (path === "/api/alerts/recommendations") {
    return jsonResponse({ recommendations: [] });
  }
  if (path.startsWith("/api/metrics")) return jsonResponse(demoMetrics());
  if (path === "/api/exports") {
    return jsonResponse({
      logs: [{ id: "txt", label: "Text", media_type: "text/plain", suffix: ".txt" }],
      metrics: [
        { id: "csv", label: "CSV", media_type: "text/csv", suffix: ".csv" },
      ],
    });
  }
  if (path.startsWith("/api/service/")) return serviceResponse(path);
  if (path === "/api/github/session") {
    return jsonResponse({
      authenticated: false,
      accounts: [],
      oauth_configured: true,
    });
  }
  if (path === "/api/github/config") {
    return jsonResponse({
      oauth_configured: true,
      client_id_set: true,
      callback_url: "https://raft.example.com/api/github/callback",
      oauth_app_url: "https://github.com/settings/applications/new",
      docs_url: "https://docs.example.com/github",
      settings_path: "/settings",
    });
  }
  if (path === "/api/github/repos") return jsonResponse({ repos: [] });
  return jsonResponse({ detail: `unmocked ${method} ${path}` }, 404);
}

function serviceResponse(path: string): Response {
  const parts = path.split("/").filter(Boolean);
  const name = decodeURIComponent(parts[2] ?? "demo-api");
  if (path.includes("/logs")) {
    return jsonResponse({ service: name, tail: 100, text: "demo-api ready\n" });
  }
  if (path.includes("/definition")) {
    return jsonResponse({
      service: name,
      app: name,
      path: "/demo/app.yaml",
      yaml: "kind: App\n",
      eligible: true,
      reason: null,
    });
  }
  if (path.includes("/http-requests")) {
    return jsonResponse({
      service: name,
      eligible: false,
      reason: null,
      scaled_to_zero: false,
      limit: 100,
      privacy: {
        query_strings: "stripped",
        cookies_authorization_bodies: "omitted",
        path_max: 200,
        user_agent_max: 80,
      },
      requests: [],
    });
  }
  const row = statusRow({
    service: name,
    name,
    status: "exited",
    external_urls: [],
  });
  return jsonResponse({
    host: { hostname: "demo-host" },
    container: {
      service: name,
      role: "app",
      app: name,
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
    presentation: row,
  });
}
