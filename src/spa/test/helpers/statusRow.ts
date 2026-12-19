/** Dummy status-table rows for SPA unit tests. */

import type { StatusRow } from "../../src/shared/api/status.ts";

export function statusRow(
  overrides: Partial<StatusRow> & { service: string },
): StatusRow {
  return {
    name: overrides.name ?? overrides.service,
    role: "app",
    group: "demo",
    status: "running",
    cpu: "12.0%",
    memory: "32.0MiB / 128.0MiB",
    started: "2026-01-01T00:00:00Z",
    uptime: "1h 2m",
    external_urls: [],
    depends_on: [],
    ...overrides,
  };
}
