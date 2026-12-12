/**
 * Reload a tab that runs a stale bundle once a newer build is served.
 *
 * Vite bakes one id into the bundle and into ``build.json``; serve echoes the
 * served id as ``X-Raft-Build`` on every response. A mismatch means this tab
 * runs an old bundle (cached shell / stale service worker): drop workers and
 * caches, then reload. At most one reload per served id per tab, so a broken
 * deploy cannot loop; after that the operator only gets a notice.
 */

import { toast } from "../chrome/toast/index.ts";
import { dropServiceWorkers } from "./signInNavigation.ts";

export const BUILD_HEADER = "X-Raft-Build";
const ATTEMPT_KEY = "raft-build-refresh-for";
const NOTICE_MS = 20_000;

export type BuildRefreshStep = "none" | "defer" | "reload" | "notify";

export type BuildRefreshInput = {
  bundle: string | null;
  served: string | null;
  /** Served id this tab already reloaded for; ``undefined`` = cannot record. */
  attempted: string | null | undefined;
  editing: boolean;
};

export function buildRefreshStep(input: BuildRefreshInput): BuildRefreshStep {
  const { bundle, served, attempted } = input;
  if (!bundle || !served || bundle === served) return "none";
  if (attempted === undefined || attempted === served) return "notify";
  return input.editing ? "defer" : "reload";
}

type Effects = {
  bundleId: () => string | null;
  attempted: () => string | null | undefined;
  /** ``false`` when the attempt could not be stored (reload would loop). */
  record: (served: string) => boolean;
  editing: () => boolean;
  reload: () => Promise<void>;
  notify: () => void;
};

let effects: Effects = browserEffects();
let settled = false;

/** Test seam: replace browser side effects; resets the per-page guard. */
export function setBuildRefreshEffectsForTests(next: Partial<Effects>): void {
  effects = { ...browserEffects(), ...next };
  settled = false;
}

/** Compare the served build with this bundle and act on a mismatch. */
export async function refreshIfStaleBuild(res: Response): Promise<void> {
  if (settled || res.status === 401) return;
  const served = res.headers.get(BUILD_HEADER);
  const step = buildRefreshStep({
    bundle: effects.bundleId(),
    served,
    attempted: effects.attempted(),
    editing: effects.editing(),
  });
  if (step === "none" || step === "defer") return;
  settled = true;
  if (step === "reload" && effects.record(served as string)) {
    await effects.reload();
    return;
  }
  effects.notify();
}

function browserEffects(): Effects {
  return {
    bundleId: () =>
      typeof __RAFT_BUILD_ID__ === "string" ? __RAFT_BUILD_ID__ : null,
    attempted: readAttempt,
    record: recordAttempt,
    editing: isEditing,
    reload: reloadFresh,
    notify: () =>
      toast.warning(
        "A newer dashboard build is live — reload the page to update.",
        NOTICE_MS,
      ),
  };
}

function readAttempt(): string | null | undefined {
  try {
    return globalThis.sessionStorage.getItem(ATTEMPT_KEY);
  } catch {
    return undefined;
  }
}

function recordAttempt(served: string): boolean {
  try {
    globalThis.sessionStorage.setItem(ATTEMPT_KEY, served);
    return true;
  } catch {
    return false;
  }
}

/** Don't yank an open form or a focused field; the next poll retries. */
function isEditing(): boolean {
  const doc = globalThis.document;
  if (!doc) return false;
  if (doc.querySelector('[role="dialog"], dialog[open]')) return true;
  const el = doc.activeElement as HTMLElement | null;
  if (!el) return false;
  return el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName);
}

async function reloadFresh(): Promise<void> {
  await dropServiceWorkers(globalThis.navigator?.serviceWorker);
  try {
    const keys = await caches.keys();
    await Promise.all(keys.map((key) => caches.delete(key)));
  } catch {
    /* Cache Storage unavailable — reload anyway */
  }
  window.location.reload();
}
