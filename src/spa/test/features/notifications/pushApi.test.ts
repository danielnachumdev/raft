import { afterEach, describe, expect, it } from "vitest";
import {
  deletePushSubscription,
  fetchDeliveryMatrix,
  fetchPushSubscriptions,
  fetchVapidPublicKey,
  patchDeliveryMatrix,
  upsertPushSubscription,
} from "../../../src/features/notifications/pushApi.ts";
import {
  installJsonFetch,
  jsonResponse,
  textResponse,
} from "../../helpers/jsonFetch.ts";

let restore: (() => void) | undefined;

afterEach(() => {
  restore?.();
  restore = undefined;
});

describe("push + delivery API", () => {
  it("loads and patches the delivery matrix", async () => {
    const payload = {
      channels: ["ops"],
      surfaces: [{ id: "alerts", label: "Alerts", group: "ops" }],
      matrix: { alerts: { inbox: true, push: false } },
    };
    const mock = installJsonFetch((url, init) => {
      if (url === "/api/notifications/delivery" && !init?.method) {
        return jsonResponse(payload);
      }
      if (url === "/api/notifications/delivery" && init?.method === "PATCH") {
        return jsonResponse(payload);
      }
      throw new Error(`${url} ${init?.method}`);
    });
    restore = mock.restore;
    expect(await fetchDeliveryMatrix()).toEqual(payload);
    expect(await patchDeliveryMatrix(payload.matrix)).toEqual(payload);
  });

  it("manages VAPID and push subscriptions", async () => {
    const row = { id: "sub-1", endpoint: "https://push.example.com/x" };
    const mock = installJsonFetch((url, init) => {
      const method = (init?.method ?? "GET").toUpperCase();
      if (url === "/api/notifications/push/vapid-public-key") {
        return jsonResponse({ publicKey: "dGVzdA" });
      }
      if (url === "/api/notifications/push/subscriptions" && method === "GET") {
        return jsonResponse({ subscriptions: [row] });
      }
      if (url === "/api/notifications/push/subscriptions" && method === "POST") {
        return jsonResponse(row);
      }
      if (url === "/api/notifications/push/subscriptions/sub-1" && method === "DELETE") {
        return jsonResponse({ ok: true });
      }
      throw new Error(`${url} ${method}`);
    });
    restore = mock.restore;
    expect(await fetchVapidPublicKey()).toEqual({ publicKey: "dGVzdA" });
    expect((await fetchPushSubscriptions()).subscriptions[0]?.id).toBe("sub-1");
    expect(
      await upsertPushSubscription({
        endpoint: row.endpoint,
        keys: { p256dh: "p", auth: "a" },
      }),
    ).toEqual(row);
    await deletePushSubscription("sub-1");
  });

  it("throws detail or a labeled status", async () => {
    const detailed = installJsonFetch(() =>
      jsonResponse({ detail: "push disabled" }, 403),
    );
    restore = detailed.restore;
    await expect(fetchVapidPublicKey()).rejects.toThrow("push disabled");
    detailed.restore();
    const unlabeled = installJsonFetch(() => textResponse("x", 500));
    restore = unlabeled.restore;
    await expect(fetchDeliveryMatrix()).rejects.toThrow("delivery 500");
  });
});
