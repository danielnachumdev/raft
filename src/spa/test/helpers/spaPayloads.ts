/** Dummy SPA UI payloads (fictional names / example hosts only). */

import type { StatusPayload } from "../../src/shared/api/status.ts";
import type { SettingsDocument, SettingsPayload } from "../../src/features/settings/settingsApi.ts";
import type { InboxPayload } from "../../src/features/inbox/inboxApi.ts";
import type { RbacDocument } from "../../src/features/rbac/rbacApi.ts";
import { statusRow } from "./statusRow.ts";
import { metricsBounds } from "../fixtures.ts";

export const BOOTSTRAP_SESSION = {
  mode: "none",
  logout: { kind: "none", path: "" },
  rbac: {
    identity: "demo-operator",
    bootstrap: true,
    permissions: [] as string[],
  },
};

export function viewerSession(permissions: string[]) {
  return {
    mode: "password",
    logout: { kind: "post", path: "/logout", next: "/login" },
    rbac: {
      identity: "demo-viewer",
      bootstrap: false,
      permissions,
    },
  };
}

export function demoStatus(overrides: Partial<StatusPayload> = {}): StatusPayload {
  return {
    host: { hostname: "demo-host", cpus: 2 },
    containers: [],
    control_plane: [
      statusRow({ service: "raft-demo", name: "raft-demo", role: "control" }),
    ],
    apps: [statusRow({ service: "demo-api", name: "demo-api" })],
    version: { package: "0.0.0", line: "raft 0.0.0", label: "0.0.0" },
    ...overrides,
  };
}

export function demoSettingsDocument(): SettingsDocument {
  return {
    logging: {
      dir: "/var/log/raft",
      file: "raft.log",
      level: "info",
      retentionMaxAgeDays: 7,
      retentionMaxBytes: 10_000_000,
    },
    edge: { http: 80, https: 443, streams: [] },
    healing: {
      enabled: true,
      intervalSeconds: 30,
      timeoutSeconds: 10,
      failThreshold: 3,
      cooldownSeconds: 60,
      maxRestarts: 5,
      escalateAfterRestarts: 8,
    },
    metrics: {
      intervalSeconds: 15,
      timeoutSeconds: 10,
      batchSize: 20,
      flushSeconds: 30,
      retentionMaxAgeDays: 2,
      retentionMaxBytes: 50_000_000,
    },
    serviceLogs: {
      enabled: true,
      intervalSeconds: 15,
      timeoutSeconds: 10,
      retentionMaxAgeDays: 2,
      retentionMaxBytes: 50_000_000,
      includeEdge: true,
    },
    acme: {
      email: "ops@example.com",
      directory: "https://acme.example.com/directory",
      renewDaysBeforeExpiry: 30,
      challenge: "http-01",
    },
    github: {
      clientId: "demo-client",
      clientSecret: "***",
      sessionTtlSeconds: 3600,
    },
    notifications: { enabled: true, channels: [] },
    alerts: { enabled: true, intervalSeconds: 30, timeoutSeconds: 10 },
    dashboard: {
      enabled: true,
      port: 8443,
      publicHost: "raft.example.com",
      tls: "acme",
      auth: {
        mode: "none",
        passwordHash: null,
        verifyUrl: null,
        signInUrl: null,
        identityHeader: "X-Demo-Identity",
        oauth: {
          provider: "github",
          redirectPath: "/oauth/callback",
          allowlistFile: "allowlist.txt",
          issuerUrl: null,
        },
      },
    },
  };
}

export function demoSettingsPayload(): SettingsPayload {
  return {
    path: "/demo/settings.yaml",
    document: demoSettingsDocument(),
    sections: [
      {
        key: "logging",
        title: "Logging",
        kind: "always",
        enabled: true,
        source: "settings.yaml",
      },
    ],
    notes: [],
    yaml: "logging:\n  dir: /var/log/raft\n",
  };
}

export function demoInbox(unread = true): InboxPayload {
  return {
    items: [
      {
        id: "firewall-recommendation:permit-http",
        source: "firewall-recommendation",
        sourceItemId: "permit-http",
        title: "Permit edge port 80",
        summary: "Allow HTTP on the demo edge",
        severity: "warn",
        href: "/settings/edge-access",
        dismissible: true,
        unread,
      },
    ],
    unreadCount: unread ? 1 : 0,
    badge: unread ? "1" : null,
    badgeSemantics: "unread",
  };
}

export function emptyInbox(): InboxPayload {
  return {
    items: [],
    unreadCount: 0,
    badge: null,
    badgeSemantics: "unread",
  };
}

export function demoRbac(): RbacDocument {
  return {
    version: 1,
    roles: [
      { id: "admin", permissions: ["*:read", "*:write"] },
      { id: "viewer", permissions: ["status:read"] },
    ],
    bindings: [{ subject: "demo-viewer", role: "viewer" }],
  };
}

export function demoMetrics() {
  return {
    window_seconds: 3600,
    from: "2026-10-04T11:00:00.000Z",
    to: "2026-10-04T12:00:00.000Z",
    cursor: null,
    available: [],
    series: [],
    events: [],
    bounds: metricsBounds(),
  };
}
