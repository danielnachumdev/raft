/** Typed client for delivery matrix + Web Push subscription APIs. */

import { apiFetch } from "../../shared/api/http.ts";

export type DeliverySurface = {
  id: string;
  label: string;
  group: string;
};

export type DeliveryMatrix = Record<string, { inbox: boolean; push: boolean }>;

export type DeliveryPayload = {
  channels: string[];
  surfaces: DeliverySurface[];
  matrix: DeliveryMatrix;
};

export type PushSubscriptionRow = {
  id: string;
  endpoint: string;
  userAgent?: string | null;
  createdAt?: string;
  updatedAt?: string;
};

async function readJson(res: Response): Promise<unknown> {
  try {
    return await res.json();
  } catch {
    return null;
  }
}

function detailOf(body: unknown): string | null {
  if (!body || typeof body !== "object") return null;
  const detail = (body as { detail?: unknown }).detail;
  if (typeof detail === "string" && detail.trim()) return detail.trim();
  return null;
}

async function jsonRequest<T>(
  url: string,
  init?: RequestInit,
  label = "request",
): Promise<T> {
  const res = await apiFetch(url, init);
  const body = await readJson(res);
  if (!res.ok) {
    throw new Error(detailOf(body) || `${label} ${res.status}`);
  }
  return body as T;
}

export async function fetchDeliveryMatrix(): Promise<DeliveryPayload> {
  return jsonRequest("/api/notifications/delivery", undefined, "delivery");
}

export async function patchDeliveryMatrix(
  matrix: DeliveryMatrix,
): Promise<DeliveryPayload> {
  return jsonRequest(
    "/api/notifications/delivery",
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ matrix }),
    },
    "patch delivery",
  );
}

export async function fetchVapidPublicKey(): Promise<{ publicKey: string }> {
  return jsonRequest(
    "/api/notifications/push/vapid-public-key",
    undefined,
    "vapid",
  );
}

export async function fetchPushSubscriptions(): Promise<{
  subscriptions: PushSubscriptionRow[];
}> {
  return jsonRequest(
    "/api/notifications/push/subscriptions",
    undefined,
    "push subscriptions",
  );
}

export async function upsertPushSubscription(body: {
  endpoint: string;
  keys: { p256dh: string; auth: string };
  userAgent?: string;
}): Promise<PushSubscriptionRow> {
  return jsonRequest(
    "/api/notifications/push/subscriptions",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
    "upsert push",
  );
}

export async function deletePushSubscription(id: string): Promise<void> {
  await jsonRequest(
    `/api/notifications/push/subscriptions/${encodeURIComponent(id)}`,
    { method: "DELETE" },
    "delete push",
  );
}
