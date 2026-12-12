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
import { DeliveryMatrixTable } from "./DeliveryMatrixTable";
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

  return (
    <section className="panel delivery-matrix" id="notifications-delivery">
      <div className="panel-head">
        <h2>Delivery</h2>
        {data ? (
          <div className="panel-head-actions">
            <DevicePushControl
              busy={deviceBusy}
              on={deviceOn}
              onEnable={() => void onEnableDevice()}
              onDisable={() => void onDisableDevice()}
            />
          </div>
        ) : null}
      </div>
      <p className="panel-lede">
        Choose inbox vs Web Push per surface. Push needs the dashboard on HTTPS
        (or localhost) and, on iOS, the installed Home Screen app.
      </p>
      {error ? (
        <p className="error-text">{error}</p>
      ) : busy && !data ? (
        <p className="muted">Loading delivery matrix…</p>
      ) : data ? (
        <div className="delivery-matrix__tables">
          <DeliveryMatrixTable
            title="Control-plane & alerts"
            surfaces={data.surfaces.filter((s) => s.group === "event")}
            matrix={data.matrix}
            onToggle={toggle}
          />
          <DeliveryMatrixTable
            title="Inbox sources"
            surfaces={data.surfaces.filter((s) => s.group === "inbox")}
            matrix={data.matrix}
            onToggle={toggle}
          />
        </div>
      ) : null}
    </section>
  );
}

function DevicePushControl(props: {
  busy: boolean;
  on: boolean;
  onEnable: () => void;
  onDisable: () => void;
}) {
  if (!pushSupported()) {
    return (
      <span className="muted delivery-matrix__device-note">
        {pushNeedsHomeScreen()
          ? "Install Raft to your Home Screen to enable Web Push on iOS."
          : "This browser does not support Web Push."}
      </span>
    );
  }
  return (
    <button
      type="button"
      className="btn btn-sm"
      disabled={props.busy}
      onClick={props.on ? props.onDisable : props.onEnable}
    >
      {props.on ? "Disable push on this device" : "Enable push on this device"}
    </button>
  );
}
