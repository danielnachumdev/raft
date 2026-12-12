/**
 * Leave the SPA for a server-owned sign-in page without looping.
 *
 * A stale service worker can answer the sign-in navigation with its cached
 * shell, which polls, gets 401 again, and navigates again — forever. Drop
 * workers before leaving and refuse a second hop inside a short window.
 */

export const SIGN_IN_LOOP_WINDOW_MS = 15_000;
const LAST_SIGN_IN_KEY = "raft-sign-in-redirect-at";

type ClaimStorage = Pick<Storage, "getItem" | "setItem">;

/** True when no sign-in redirect happened within the loop window. */
export function claimSignInRedirect(
  storage: ClaimStorage | null,
  now: number,
): boolean {
  if (!storage) return true;
  try {
    const last = Number(storage.getItem(LAST_SIGN_IN_KEY) || 0);
    if (now - last < SIGN_IN_LOOP_WINDOW_MS) return false;
    storage.setItem(LAST_SIGN_IN_KEY, String(now));
  } catch {
    /* storage blocked — fall back to the per-page guard */
  }
  return true;
}

/** Unregister every worker so the next navigation goes to the network. */
export async function dropServiceWorkers(
  container: Pick<ServiceWorkerContainer, "getRegistrations"> | undefined,
): Promise<void> {
  if (!container) return;
  try {
    const regs = await container.getRegistrations();
    await Promise.all(regs.map((reg) => reg.unregister()));
  } catch {
    /* unsupported / insecure context — navigate anyway */
  }
}

export async function navigateToSignIn(url: string): Promise<void> {
  if (!claimSignInRedirect(sessionStorageOrNull(), Date.now())) {
    console.warn("raft: sign-in redirect suppressed (loop guard)", url);
    return;
  }
  await dropServiceWorkers(globalThis.navigator?.serviceWorker);
  window.location.assign(url);
}

function sessionStorageOrNull(): ClaimStorage | null {
  try {
    return globalThis.sessionStorage ?? null;
  } catch {
    return null;
  }
}
