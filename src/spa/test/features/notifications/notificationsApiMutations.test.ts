import { afterEach, describe, expect, it } from "vitest";
import { appResourceCache } from "../../../src/shared/cache/index.ts";
import {
  deleteNotificationChannel,
  sendNotificationTest,
  updateNotificationChannel,
} from "../../../src/features/notifications/notificationsApi.ts";
import {
  installJsonFetch,
  jsonResponse,
  textResponse,
} from "../../helpers/jsonFetch.ts";

let restore: (() => void) | undefined;

afterEach(() => {
  restore?.();
  restore = undefined;
  appResourceCache.clear();
});

describe("notification channel mutations", () => {
  it("updates, tests, and deletes a channel", async () => {
    const channel = {
      id: "ops",
      type: "webhook",
      enabled: false,
      settings: {},
    };
    const mock = installJsonFetch((url, init) => {
      const method = (init?.method ?? "GET").toUpperCase();
      if (url === "/api/notifications/channels/ops" && method === "PUT") {
        return jsonResponse(channel);
      }
      if (url === "/api/notifications/channels/ops/test" && method === "POST") {
        return jsonResponse({ ok: true, deliveries: [], message: "sent" });
      }
      if (url === "/api/notifications/channels/ops" && method === "DELETE") {
        return jsonResponse({ ok: true, deleted: "ops" });
      }
      throw new Error(`${url} ${method}`);
    });
    restore = mock.restore;
    expect(await updateNotificationChannel("ops", { enabled: false })).toEqual(
      channel,
    );
    expect((await sendNotificationTest("ops")).message).toBe("sent");
    expect(await deleteNotificationChannel("ops")).toEqual({
      ok: true,
      deleted: "ops",
    });
  });

  it("throws detail or a labeled status", async () => {
    const detailed = installJsonFetch(() =>
      jsonResponse({ detail: "channel missing" }, 404),
    );
    restore = detailed.restore;
    await expect(sendNotificationTest("gone")).rejects.toThrow("channel missing");
    detailed.restore();
    const unlabeled = installJsonFetch(() => textResponse("x", 500));
    restore = unlabeled.restore;
    await expect(sendNotificationTest("ops")).rejects.toThrow("send test 500");
  });
});
