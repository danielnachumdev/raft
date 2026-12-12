/** Shared JSON error parsing + session-aware fetch for `/api/*`. */

import { refreshIfStaleBuild } from "./buildRefresh.ts";
import {
  redirectIfAuthChallenge,
  redirectIfDashboardUnauth,
} from "./sessionRedirect.ts";

export async function readJsonBody(res: Response): Promise<unknown> {
  try {
    return await res.json();
  } catch {
    return null;
  }
}

export function detailFromBody(body: unknown): string | null {
  if (!body || typeof body !== "object") return null;
  const detail = (body as { detail?: unknown }).detail;
  if (typeof detail === "string" && detail.trim()) return detail.trim();
  return null;
}

/**
 * ``fetch`` for dashboard APIs: same-origin cookies + redirect on
 * ``dashboard_unauthenticated`` (expired session / PWA recovery) + reload
 * when the server ships a newer build than this bundle.
 */
export async function apiFetch(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  const res = await fetch(input, {
    credentials: "same-origin",
    ...init,
    redirect: init?.redirect ?? "manual",
  });
  redirectIfAuthChallenge(res);
  await redirectIfDashboardUnauth(res);
  refreshIfStaleBuild(res).catch((err: unknown) => {
    console.warn("raft: stale-build refresh failed", err);
  });
  return res;
}
