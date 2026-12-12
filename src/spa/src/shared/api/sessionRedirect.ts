/** Redirect once when the dashboard session is gone (PWA-safe recovery). */

import { navigateToSignIn } from "./signInNavigation.ts";

export const DASHBOARD_UNAUTHENTICATED = "dashboard_unauthenticated";

const DEFAULT_LOGIN_PATH = "/login";

let redirecting = false;
let assignLocation: (url: string) => void = (url) => {
  void navigateToSignIn(url);
};

/** Test seam: reset the one-shot redirect guard. */
export function resetSessionRedirectForTests(): void {
  redirecting = false;
}

/** Test seam: replace ``window.location.assign``. */
export function setSessionRedirectAssignForTests(
  assign: (url: string) => void,
): void {
  assignLocation = assign;
}

export function authCodeFromBody(body: unknown): string | null {
  if (!body || typeof body !== "object") return null;
  const code = (body as { code?: unknown }).code;
  if (typeof code === "string" && code.trim()) return code.trim();
  return null;
}

export function loginPathFromBody(body: unknown): string {
  if (!body || typeof body !== "object") return DEFAULT_LOGIN_PATH;
  const login = (body as { login?: unknown }).login;
  if (!login || typeof login !== "object") return DEFAULT_LOGIN_PATH;
  const path = (login as { path?: unknown }).path;
  if (typeof path === "string" && path.trim()) return path.trim();
  return DEFAULT_LOGIN_PATH;
}

/** If ``res`` is a coded dashboard-unauth 401, navigate to login once. */
export async function redirectIfDashboardUnauth(
  res: Response,
): Promise<void> {
  if (res.status !== 401 || redirecting) return;
  const body = await readCloneJson(res);
  if (authCodeFromBody(body) !== DASHBOARD_UNAUTHENTICATED) return;
  redirecting = true;
  assignLocation(loginPathFromBody(body));
}

/**
 * Manual fetch redirects hide Location. Reload ``/`` once so the document
 * request can start a single login instead of minting a CSRF cookie per poll.
 */
export function redirectIfAuthChallenge(res: Response): void {
  if (redirecting) return;
  const challenged =
    res.type === "opaqueredirect" || (res.status >= 300 && res.status < 400);
  if (!challenged) return;
  redirecting = true;
  assignLocation("/");
}

async function readCloneJson(res: Response): Promise<unknown> {
  try {
    return await res.clone().json();
  } catch {
    return null;
  }
}
