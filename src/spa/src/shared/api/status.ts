/** Status snapshot types + `/api/status` client. */

import { apiFetch } from "./http.ts";

export type StatusRow = {
  service: string;
  name: string;
  role: string;
  group: string;
  status: string;
  cpu: string;
  memory: string;
  started: string;
  uptime: string;
  external_urls: string[];
  /** Compose service ids from App ``spec.dependsOn`` (empty when none). */
  depends_on?: string[];
};

export type RegistryIssue = {
  file: string;
  error: string;
};

/** Installed raft package version from serve ``GET /api/status``. */
export type RaftVersion = {
  /** Packaging semver (e.g. ``0.11.0``). */
  package: string;
  /** Operator line matching ``raft --version`` (e.g. ``raft 0.11.0 (editable …)``). */
  line: string;
  /** Short chrome label: semver for wheels, ``rev@sha`` for git installs. */
  label?: string;
  /** GitHub commit URL for non-release installs when a SHA is known. */
  url?: string;
};

/** Top-bar version text: ``v0.12.7`` for semver, git ``rev@sha`` labels as-is. */
export function versionChromeText(version: RaftVersion): string {
  const text = version.label?.trim() || version.package;
  return /^\d/.test(text) ? `v${text}` : text;
}

/** Host facts from ``GET /api/status`` (VM identity + resource snapshot). */
export type HostStatus = {
  hostname?: string;
  fqdn?: string | null;
  cpus?: number | null;
  loadavg?: number[] | null;
  uptime_seconds?: number | null;
  memory?: {
    total_bytes?: number | null;
    available_bytes?: number | null;
    used_bytes?: number | null;
    used_percent?: number | null;
  } | null;
  disk?: {
    path?: string | null;
    total_bytes?: number | null;
    used_bytes?: number | null;
    free_bytes?: number | null;
    used_percent?: number | null;
  } | null;
  [key: string]: unknown;
};

export type StatusPayload = {
  host: HostStatus;
  containers: unknown[];
  control_plane: StatusRow[];
  apps: StatusRow[];
  /** Applied manifests under services/ that failed to parse (others still load). */
  registry_issues?: RegistryIssue[];
  /** Running raft install; omit only on stale cached payloads. */
  version?: RaftVersion;
  /** Controller ``resources.jsonl`` sample ts used for CPU/mem overlay (serve). */
  resources_as_of?: string | null;
};

/** Dashboard status poll while the tab is visible (tight bound for out-of-band apply). */
export const STATUS_POLL_MS = 2000;

/** Fixed browser tab title — never includes hostname or service name. */
export const DASHBOARD_DOCUMENT_TITLE = "Raft";

export function servicePath(service: string): string {
  return `/service/${encodeURIComponent(service)}`;
}

export function serviceLogsPath(service: string): string {
  return `${servicePath(service)}#logs`;
}

export async function fetchStatus(): Promise<StatusPayload> {
  const res = await apiFetch("/api/status");
  if (!res.ok) {
    throw new Error(`status ${res.status}`);
  }
  return (await res.json()) as StatusPayload;
}
