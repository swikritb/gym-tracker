/**
 * The service worker, served from /sw.js. It's built per deploy (the version
 * below changes), so an open app notices a new deploy and offers to reload.
 *
 * What it does:
 * - App files (/_next/static, icons): cache-first; they never change once built.
 * - Pages: network first; the last copy of each is kept so the app still opens
 *   with no signal (falls back to Home, then to a small offline page).
 * - Everything else (Server Actions, RSC requests, auth): untouched.
 * The page caches hold the signed-in user's data, so they're cleared on
 * sign-out (see clearAppCaches in src/lib/pwa.ts).
 */
const VERSION = process.env.VERCEL_GIT_COMMIT_SHA ?? process.env.VERCEL_DEPLOYMENT_ID ?? "dev";

const SOURCE = `
const VERSION = ${JSON.stringify(VERSION)};
const STATIC = "repslift-static";
const PAGES = "repslift-pages";
const MAX_STATIC = 300;
const PAGE_TIMEOUT = 6000;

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

self.addEventListener("message", (event) => {
  const type = event.data && event.data.type;
  if (type === "SKIP_WAITING") self.skipWaiting();
  if (type === "WARM") event.waitUntil(warm(event.data.urls || []));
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
    event.respondWith(page(req));
  } else if (["/_next/static/", "/icons/", "/splash/", "/apple-icon", "/icon"].some((p) => url.pathname.startsWith(p))) {
    event.respondWith(cacheFirst(req));
  }
});

async function page(req) {
  const cache = await caches.open(PAGES);
  try {
    const res = await withTimeout(fetch(req), PAGE_TIMEOUT);
    // Only real pages: not redirects (e.g. to /login) or errors.
    if (res.ok && !res.redirected && res.type === "basic") cache.put(pageKey(req.url), res.clone());
    return res;
  } catch {
    return (
      (await cache.match(pageKey(req.url))) ||
      (await cache.match(pageKey(self.location.origin + "/"))) ||
      new Response(OFFLINE_HTML, { headers: { "Content-Type": "text/html; charset=utf-8" } })
    );
  }
}

async function cacheFirst(req) {
  const cache = await caches.open(STATIC);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok && res.type === "basic") {
    await cache.put(req, res.clone());
    trim(cache);
  }
  return res;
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

/** One cached copy per page, whatever the query string. */
function pageKey(href) {
  const u = new URL(href);
  return u.origin + u.pathname;
}

async function trim(cache) {
  const keys = await cache.keys();
  for (const k of keys.slice(0, Math.max(0, keys.length - MAX_STATIC))) await cache.delete(k);
}

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("timeout")), ms);
    promise.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
  });
}

// "Rest over" and other notifications: tapping one opens (or focuses) the app.
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      const open = list.find((c) => new URL(c.url).origin === self.location.origin);
      return open ? open.focus() : self.clients.openWindow(event.notification.data?.url || "/");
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
