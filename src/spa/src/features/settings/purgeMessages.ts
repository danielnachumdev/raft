/** Copy for purge start / finish toasts (PII-free; reclaim is Docker summary). */

export function purgeStartedMessage(): string {
  return "Purge started — removing unused images in the background.";
}

export function purgeSuccessMessage(human: string): string {
  if (!human || human === "0B" || human === "-") {
    return "Purge finished — nothing to reclaim (0B).";
  }
  return `Purge finished — reclaimed ${human}.`;
}

export function purgeFailureMessage(_detail?: string): string {
  return "Purge failed. Try again later.";
}

/** Confirm dialog body; includes preview reclaim size when known. */
export function purgeConfirmMessage(reclaimableHuman?: string): string {
  const base =
    "Removes Docker images not used by any container and unused " +
    "build cache. Images still attached to running or stopped " +
    "containers are kept. Volumes (App data) are not touched.";
  const reclaim = (reclaimableHuman || "").trim();
  if (!reclaim) return base;
  return `${base} About ${reclaim} can be freed.`;
}
