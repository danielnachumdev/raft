import { useState } from "react";
import { ConfirmPopup } from "../../shared/chrome/ConfirmPopup";
import { toast } from "../../shared/chrome/toast";
import { postPurge } from "../../shared/api";
import {
  purgeConfirmMessage,
  purgeFailureMessage,
  purgeStartedMessage,
  purgeSuccessMessage,
} from "./purgeMessages";
import "./PurgeButton.css";

type Props = {
  /** From GET /api/purge preview; shown in the confirm dialog when known. */
  reclaimableHuman?: string;
  /** Called after a successful purge so the parent can refresh sizes. */
  onFinished?: () => void;
};

/** Settings → Storage: confirm, then background POST /api/purge with toasts. */
export function PurgeButton(props: Props) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  return (
    <>
      <button
        type="button"
        className={busy ? "btn is-loading" : "btn"}
        onClick={() => setOpen(true)}
        disabled={busy}
        aria-busy={busy}
        aria-label="Purge unused Docker images"
        title="Remove unused Docker images and build cache"
        id="stack-purge"
      >
        {busy ? (
          <span className="spinner btn-spinner" aria-hidden="true" />
        ) : null}
        Purge unused images
      </button>
      <ConfirmPopup
        open={open}
        title="Purge unused images?"
        message={purgeConfirmMessage(props.reclaimableHuman)}
        confirmLabel="Purge"
        danger={false}
        onCancel={() => setOpen(false)}
        onConfirm={() => startPurge()}
      />
    </>
  );

  /** Dismiss confirm immediately; purge runs in the background with toasts. */
  function startPurge() {
    setOpen(false);
    if (busy) return;
    setBusy(true);
    toast.regular(purgeStartedMessage());
    void runPurge();
  }

  async function runPurge() {
    try {
      const result = await postPurge();
      toast.good(purgeSuccessMessage(result.reclaimed_human));
      props.onFinished?.();
    } catch (err) {
      if (err instanceof Error) console.error(err);
      toast.bad(purgeFailureMessage());
    } finally {
      setBusy(false);
    }
  }
}
