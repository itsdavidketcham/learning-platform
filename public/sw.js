const CACHE_NAME = "lumo-shell-v3";
const OFFLINE_PAPERS_CACHE = "lumo-offline-papers-v1";
const APP_SHELL = ["/", "/offline.html"];
const PRIVATE_ROUTES = [
  "/dashboard",
  "/focus",
  "/journal",
  "/academic-support",
  "/assessments",
  "/security",
  "/profile",
  "/onboarding/avatar",
  "/admin",
  "/tutor",
  "/help",
  "/past-papers",
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
];
const OFFLINE_APP_ROUTES = ["/dashboard", "/focus", "/journal", "/assessments", "/past-papers", "/help"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys
        .filter((key) => key.startsWith("lumo-shell-") && key !== CACHE_NAME)
        .map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET") return;

  if (url.origin !== self.location.origin) {
    if (!url.pathname.includes("/storage/v1/object/public/past-papers/")) return;
    event.respondWith(
      caches.open(OFFLINE_PAPERS_CACHE)
        .then((cache) => cache.match(request))
        .then((cached) => cached || fetch(request)),
    );
    return;
  }

  if (request.mode === "navigate") {
    const isPrivate = PRIVATE_ROUTES.some((route) =>
      url.pathname === route || url.pathname.startsWith(`${route}/`));
    const canOpenOffline = OFFLINE_APP_ROUTES.some((route) =>
      url.pathname === route || url.pathname.startsWith(`${route}/`));
    event.respondWith(
      fetch(request).catch(async () => {
        const fallback = canOpenOffline
          ? (await caches.match("/")) || await caches.match("/offline.html")
          : isPrivate
            ? await caches.match("/offline.html")
            : (await caches.match("/")) || await caches.match("/offline.html");
        return fallback || Response.error();
      }),
    );
    return;
  }

  if (["script", "style", "font", "image"].includes(request.destination)) {
    event.respondWith(
      caches.match(request).then((cached) => cached || fetch(request).then((response) => {
        if (response.ok) {
          const copy = response.clone();
          void caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return response;
      })),
    );
  }
});
