import { useCallback, useEffect, useState } from "react";
import {
  fetchPurgePreview,
  type PurgePreview,
} from "../../../shared/api/index.ts";
import { formatBytes } from "../../../shared/format.ts";
import { SectionCard } from "../SectionCard";
import { PurgeButton } from "../PurgeButton";

/** Host storage optimization — not part of settings.yaml. */
export function StorageSection() {
  const [preview, setPreview] = useState<PurgePreview | null>(null);
  const [loadError, setLoadError] = useState(false);

  const refresh = useCallback(async () => {
    try {
      setPreview(await fetchPurgePreview());
      setLoadError(false);
    } catch {
      setLoadError(true);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return (
    <SectionCard
      id="settings-storage"
      title="Storage"
      hint="Cleanup actions that free Docker disk on this host. They do not change host settings."
    >
      <div className="settings-storage-block">
        <h3 className="settings-storage-title">Purge unused images</h3>
        <p className="muted settings-storage-copy">
          Removes unused images and build cache. Images still attached to
          containers are kept. App volumes and secrets are not touched.
        </p>
        <PurgeReclaimFacts preview={preview} loadError={loadError} />
        <PurgeButton
          reclaimableHuman={preview?.reclaimable_human}
          onFinished={() => void refresh()}
        />
      </div>
    </SectionCard>
  );
}

function PurgeReclaimFacts(props: {
  preview: PurgePreview | null;
  loadError: boolean;
}) {
  if (props.loadError) {
    return (
      <p className="muted settings-storage-copy" role="status">
        Could not load reclaimable disk sizes.
      </p>
    );
  }
  if (props.preview == null) {
    return (
      <p className="muted settings-storage-copy" role="status">
        Measuring reclaimable Docker disk…
      </p>
    );
  }
  const p = props.preview;
  return (
    <dl className="settings-storage-facts">
      <div>
        <dt>Unused images</dt>
        <dd>
          <span className="mono">{p.images_reclaimable_human}</span>
          <span className="muted settings-storage-fact-sub">
            {" "}
            of {formatBytes(p.images_size_bytes)} images
          </span>
        </dd>
      </div>
      <div>
        <dt>Build cache</dt>
        <dd>
          <span className="mono">{p.builder_reclaimable_human}</span>
          <span className="muted settings-storage-fact-sub">
            {" "}
            of {formatBytes(p.builder_size_bytes)} cache
          </span>
        </dd>
      </div>
      <div>
        <dt>Purge can free</dt>
        <dd className="mono">{p.reclaimable_human}</dd>
      </div>
    </dl>
  );
}
