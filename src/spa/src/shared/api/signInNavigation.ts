/**
 * Leave the SPA for a server-owned sign-in page without looping.
 *
 * A stale service worker can answer the sign-in navigation with its cached
 * shell, which polls, gets 401 again, and navigates again — forever. Drop
 * workers before leaving and allow at most one hop per window; a hop inside
 * the window is deferred (never dropped, or the page would sit on 401s).
 */

export const SIGN_IN_LOOP_WINDOW_MS = 15_000;
const LAST_SIGN_IN_KEY = "raft-sign-in-redirect-at";

type ClaimStorage = Pick<Storage, "getItem" | "setItem">;

/** ``0`` claims the hop now (and records it); otherwise ms until allowed. */
export function signInDelayMs(storage: ClaimStorage | null, now: number): number {
  if (!storage) return 0;
  try {
    const last = Number(storage.getItem(LAST_SIGN_IN_KEY) || 0);
    const wait = last + SIGN_IN_LOOP_WINDOW_MS - now;
    if (wait > 0) return wait;
    storage.setItem(LAST_SIGN_IN_KEY, String(now));
  } catch {
    /* storage blocked — fall back to the per-page guard */
  }
  return 0;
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
  const wait = signInDelayMs(sessionStorageOrNull(), Date.now());
  if (wait > 0) {
    console.warn(`raft: sign-in redirect deferred ${wait}ms (loop guard)`, url);
    setTimeout(() => void navigateToSignIn(url), wait);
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
