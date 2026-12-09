/**
 * The service worker, served from /sw.js. It's built per deploy (the version
 * below changes), so an open app notices a new deploy and offers to reload.
 *
 * What it does:
 * - App files (/_next/static): cache-first; they never change once built.
 *   Icons/launch screens: saved copy first, refreshed in the background.
 * - Pages: network first; the last copy of each is kept so the app still opens
 *   with no signal (falls back to Home, then to a small offline page). A very
 *   slow load shows the saved copy while the new one keeps loading.
 * - Rest-timer alert while the app is in the background (REST message).
 * - Everything else (Server Actions, RSC requests, auth): untouched.
 * The page cache holds the signed-in user's data, so it's cleared on sign-out,
 * when a page redirects to /login, on the login page, and when another
 * account signs in (see src/lib/pwa.ts).
 */
const VERSION = process.env.VERCEL_GIT_COMMIT_SHA ?? process.env.VERCEL_DEPLOYMENT_ID ?? "dev";

const SOURCE = `
const VERSION = ${JSON.stringify(VERSION)};
const STATIC = "repslift-static";
const PAGES = "repslift-pages";
const MAX_STATIC = 300;
const MAX_PAGES = 60;
/** After this long, show the saved copy while the network keeps loading (and saves) the new one. */
const PAGE_TIMEOUT = 6000;
/** Pages that never fall back to the cached Home (signed-out pages). */
const PUBLIC = ["/login", "/signup", "/forgot-password", "/recover", "/privacy", "/terms"];

const OFFLINE_HTML = \`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="#0a0b0a"><title>Offline · RepsLift</title></head>
<body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#0a0b0a;color:#edefea;font-family:system-ui,sans-serif;text-align:center;padding:24px">
<div><p style="font-size:13px;letter-spacing:.16em;text-transform:uppercase;color:#c8ff3a;margin:0 0 12px">Offline</p>
<h1 style="margin:0 0 8px;font-size:28px">No connection</h1>
<p style="margin:0 0 24px;color:#8f948c">Open RepsLift once while online and it will work offline after that.</p>
<button onclick="location.reload()" style="min-height:48px;padding:0 24px;border:0;border-radius:3px;background:#c8ff3a;color:#0a0b0a;font-weight:600;font-size:15px">Try again</button></div></body></html>\`;

self.addEventListener("install", () => {
  // The first install takes over straight away; later versions wait until the
  // user taps "Reload" (see the update prompt), so a page never runs mixed code.
  if (!self.registration.active) self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

let restAlert = null;

self.addEventListener("message", (event) => {
  const data = event.data || {};
  if (data.type === "SKIP_WAITING") self.skipWaiting();
  if (data.type === "WARM") event.waitUntil(warm(data.urls || []));
  if (data.type === "CLEAR") event.waitUntil(caches.delete(PAGES));
  // Rest timer while the app is in the background: the page's own timers get
  // paused, so the worker keeps the countdown (as long as the phone lets it run).
  if (data.type === "REST") {
    if (restAlert) restAlert.cancel();
    let cancelled = false;
    let timer;
    const done = new Promise((resolve) => {
      timer = setTimeout(resolve, Math.max(0, data.at - Date.now()));
      restAlert = { cancel() { cancelled = true; clearTimeout(timer); resolve(); } };
    }).then(async () => {
      if (cancelled) return;
      restAlert = null;
      // App on screen: its own toast and buzz are enough.
      const windows = await self.clients.matchAll({ type: "window" });
      if (windows.some((c) => c.visibilityState === "visible")) return;
      return self.registration.showNotification("Rest over", {
        body: "Time for the next set",
        tag: "rest",
        renotify: true, // buzz again even if the last one is still showing
        icon: "/icons/192",
        badge: "/icons/192",
        data: { url: "/" },
      });
    });
    event.waitUntil(done);
  }
  if (data.type === "REST_CANCEL" && restAlert) restAlert.cancel();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/auth/") || url.pathname === "/sw.js") return;
  // Client-side navigations and prefetches (RSC payloads): leave to the app,
  // which falls back to a full page load when they fail offline.
  if (req.headers.get("RSC") || url.searchParams.has("_rsc")) return;

  if (req.mode === "navigate") {
    event.respondWith(page(event));
  } else if (url.pathname.startsWith("/_next/static/")) {
    // Hashed file names: a file never changes once built.
    event.respondWith(cacheFirst(event));
  } else if (["/icons/", "/splash/", "/apple-icon", "/icon"].some((p) => url.pathname.startsWith(p))) {
    // Same name across deploys: show the saved copy, refresh it in the background.
    event.respondWith(staleWhileRevalidate(event));
  }
});

async function page(event) {
  const req = event.request;
  const url = new URL(req.url);
  const cache = await caches.open(PAGES);
  const key = pageKey(req.url);

  const network = fetch(req).then(async (res) => {
    if (res.redirected && new URL(res.url).pathname === "/login") {
      // Signed out (expired, or signed out elsewhere): this phone must not keep their pages.
      await caches.delete(PAGES);
    } else if (res.ok && !res.redirected && res.type === "basic") {
      await cache.put(key, res.clone());
      await trim(cache, MAX_PAGES);
    }
    return res;
  });
  // Let the save finish even if the saved copy was shown first.
  event.waitUntil(network.then(() => {}, () => {}));

  const cached = await cache.match(key);
  try {
    if (!cached) return await network;
    return await Promise.race([network, sleep(PAGE_TIMEOUT).then(() => cached)]);
  } catch {
    // Really offline.
    if (cached) return cached;
    if (!PUBLIC.includes(url.pathname)) {
      const home = await cache.match(pageKey(self.location.origin + "/"));
      if (home) return home;
    }
    return new Response(OFFLINE_HTML, { headers: { "Content-Type": "text/html; charset=utf-8" } });
  }
}

async function cacheFirst(event) {
  const cache = await caches.open(STATIC);
  const hit = await cache.match(event.request);
  if (hit) return hit;
  const res = await fetch(event.request);
  if (res.ok && res.type === "basic") event.waitUntil(cache.put(event.request, res.clone()).then(() => trim(cache, MAX_STATIC)));
  return res;
}

async function staleWhileRevalidate(event) {
  const cache = await caches.open(STATIC);
  const hit = await cache.match(event.request);
  const fresh = fetch(event.request).then(async (res) => {
    if (res.ok && res.type === "basic") await cache.put(event.request, res.clone());
    return res;
  });
  event.waitUntil(fresh.then(() => {}, () => {}));
  return hit || fresh;
}

/** Fetch the main pages once, so they open offline even if not visited yet. */
async function warm(urls) {
  const cache = await caches.open(PAGES);
  await Promise.all(
    urls.map(async (u) => {
      try {
        const res = await fetch(u, { credentials: "same-origin" });
        if (res.ok && !res.redirected) await cache.put(pageKey(new URL(u, self.location.origin).href), res);
      } catch {}
    }),
  );
}

/** One saved copy per page and query (e.g. /progress?exercise=…), without the hash. */
function pageKey(href) {
  const u = new URL(href);
  return u.origin + u.pathname + u.search;
}

/** Drop the oldest entries beyond \`max\`. */
async function trim(cache, max) {
  const keys = await cache.keys();
  for (const k of keys.slice(0, Math.max(0, keys.length - max))) await cache.delete(k);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Tapping a notification opens (or focuses) the app.
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      const open = list.find((c) => new URL(c.url).origin === self.location.origin);
      return open ? open.focus() : self.clients.openWindow((event.notification.data && event.notification.data.url) || "/");
    }),
  );
});
`;

export function GET() {
  return new Response(SOURCE, {
    headers: {
      "Content-Type": "application/javascript; charset=utf-8",
      // Always check for a new version.
      "Cache-Control": "no-cache, no-store, must-revalidate",
    },
  });
}
