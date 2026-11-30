/// <reference lib="webworker" />
import { clientsClaim } from "workbox-core";
import {
  cleanupOutdatedCaches,
  createHandlerBoundToURL,
  precacheAndRoute,
} from "workbox-precaching";
import { NavigationRoute, registerRoute } from "workbox-routing";
import { NetworkOnly } from "workbox-strategies";

declare let self: ServiceWorkerGlobalScope;

precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();
clientsClaim();

registerRoute(
  ({ url }) =>
    url.pathname.startsWith("/api/") || url.pathname.startsWith("/oauth2/"),
  new NetworkOnly(),
);

registerRoute(
  new NavigationRoute(createHandlerBoundToURL("/index.html"), {
    denylist: [/^\/api\//, /^\/oauth2\//],
  }),
);

type PushPayload = {
  title?: string;
  body?: string;
  url?: string;
};

self.addEventListener("push", (event) => {
  event.waitUntil(handlePush(event));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = String(
    (event.notification.data as { url?: string } | undefined)?.url || "/",
  );
  event.waitUntil(openOrFocus(target));
});

async function handlePush(event: PushEvent): Promise<void> {
  const payload = await readPayload(event);
  await self.registration.showNotification(payload.title || "Raft", {
    body: payload.body || "",
    data: { url: payload.url || "/" },
    tag: `raft-${payload.url || "inbox"}`,
  });
}

async function readPayload(event: PushEvent): Promise<PushPayload> {
  if (!event.data) return {};
  try {
    return event.data.json() as PushPayload;
  } catch {
    return { body: event.data.text() };
  }
}

async function openOrFocus(url: string): Promise<void> {
  const abs = new URL(url, self.location.origin).href;
  const all = await self.clients.matchAll({
    type: "window",
    includeUncontrolled: true,
  });
  for (const client of all) {
    if ("focus" in client) {
      await client.focus();
      if ("navigate" in client) {
        await (client as WindowClient).navigate(abs);
      }
      return;
    }
  }
  await self.clients.openWindow(abs);
}
