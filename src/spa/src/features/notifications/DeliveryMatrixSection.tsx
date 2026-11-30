import { useEffect, useState } from "react";
import { toast } from "../../shared/chrome/toast";
import { userFacingError } from "../../shared/userFacingError.ts";
import {
  disableWebPush,
  enableWebPush,
  pushNeedsHomeScreen,
  pushSupported,
  syncPushSubscriptionIfGranted,
} from "../../lib/webPush";
import {
  fetchDeliveryMatrix,
  fetchPushSubscriptions,
  patchDeliveryMatrix,
  type DeliveryMatrix,
  type DeliveryPayload,
} from "./pushApi";
import "./DeliveryMatrixSection.css";

/** Surface × channel toggles + this-device Web Push enable. */
export function DeliveryMatrixSection() {
  const [data, setData] = useState<DeliveryPayload | null>(null);
  const [busy, setBusy] = useState(true);
  const [deviceBusy, setDeviceBusy] = useState(false);
  const [deviceOn, setDeviceOn] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function reload() {
    setError(null);
    setBusy(true);
    try {
      const [delivery, subs] = await Promise.all([
        fetchDeliveryMatrix(),
        fetchPushSubscriptions(),
      ]);
      setData(delivery);
      setDeviceOn(subs.subscriptions.length > 0);
      await syncPushSubscriptionIfGranted().catch(() => undefined);
    } catch (err) {
      setError(userFacingError(err, "Failed to load delivery settings"));
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    void reload();
  }, []);

  async function toggle(surfaceId: string, channel: "inbox" | "push") {
    if (!data) return;
    const current = data.matrix[surfaceId] || { inbox: true, push: false };
    const next: DeliveryMatrix = {
      ...data.matrix,
      [surfaceId]: { ...current, [channel]: !current[channel] },
    };
    setData({ ...data, matrix: next });
    try {
      const saved = await patchDeliveryMatrix({
        [surfaceId]: next[surfaceId],
      });
      setData(saved);
    } catch (err) {
      toast.bad(userFacingError(err, "Failed to save delivery toggle"));
      void reload();
    }
  }

  async function onEnableDevice() {
    setDeviceBusy(true);
    try {
      await enableWebPush();
      setDeviceOn(true);
      toast.good("Push enabled on this device");
      void reload();
    } catch (err) {
      toast.bad(userFacingError(err, "Could not enable push"));
    } finally {
      setDeviceBusy(false);
    }
  }

  async function onDisableDevice() {
    setDeviceBusy(true);
    try {
      await disableWebPush();
      setDeviceOn(false);
      toast.good("Push disabled on this device");
      void reload();
    } catch (err) {
      toast.bad(userFacingError(err, "Could not disable push"));
    } finally {
      setDeviceBusy(false);
    }
  }

  if (busy && !data) {
    return <p className="muted">Loading delivery matrix…</p>;
  }
  if (error) return <p className="error-text">{error}</p>;
  if (!data) return null;

  const events = data.surfaces.filter((s) => s.group === "event");
  const inbox = data.surfaces.filter((s) => s.group === "inbox");

  return (
    <section className="delivery-matrix" id="notifications-delivery">
      <header className="delivery-matrix__head">
        <h2>Delivery</h2>
        <p className="muted">
          Choose inbox vs Web Push per surface. Push needs the dashboard on HTTPS
          (or localhost) and, on iOS, the installed Home Screen app.
        </p>
      </header>

      <div className="delivery-matrix__device">
        {!pushSupported() && pushNeedsHomeScreen() ? (
          <p className="muted">
            Install Raft to your Home Screen to enable Web Push on iOS.
          </p>
        ) : !pushSupported() ? (
          <p className="muted">This browser does not support Web Push.</p>
        ) : deviceOn ? (
          <button
            type="button"
            className="btn"
            disabled={deviceBusy}
            onClick={() => void onDisableDevice()}
          >
            Disable push on this device
          </button>
        ) : (
          <button
            type="button"
            className="btn btn-primary"
            disabled={deviceBusy}
            onClick={() => void onEnableDevice()}
          >
            Enable push on this device
          </button>
        )}
      </div>

      <MatrixTable
        title="Control-plane & alerts"
        surfaces={events}
        matrix={data.matrix}
        onToggle={toggle}
      />
      <MatrixTable
        title="Inbox sources"
        surfaces={inbox}
        matrix={data.matrix}
        onToggle={toggle}
      />
    </section>
  );
}

function MatrixTable({
  title,
  surfaces,
  matrix,
  onToggle,
}: {
  title: string;
  surfaces: DeliveryPayload["surfaces"];
  matrix: DeliveryMatrix;
  onToggle: (id: string, channel: "inbox" | "push") => void;
}) {
  if (!surfaces.length) return null;
  return (
    <div className="delivery-matrix__table-wrap">
      <h3>{title}</h3>
      <table className="delivery-matrix__table">
        <thead>
          <tr>
            <th scope="col">Surface</th>
            <th scope="col">Inbox</th>
            <th scope="col">Push</th>
          </tr>
        </thead>
        <tbody>
          {surfaces.map((surface) => {
            const row = matrix[surface.id] || { inbox: true, push: false };
            return (
              <tr key={surface.id}>
                <th scope="row">{surface.label}</th>
                <td>
                  <input
                    type="checkbox"
                    checked={row.inbox}
                    aria-label={`${surface.label} inbox`}
                    onChange={() => onToggle(surface.id, "inbox")}
                  />
                </td>
                <td>
                  <input
                    type="checkbox"
                    checked={row.push}
                    aria-label={`${surface.label} push`}
                    onChange={() => onToggle(surface.id, "push")}
                  />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
