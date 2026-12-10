// Lưu sẵn khung app để mở nhanh và mở được cả khi mất mạng (dữ liệu chat vẫn cần mạng).
const CACHE = "chat-congty-v2";
const SHELL = ["./", "index.html", "app.js", "backend-firebase.js", "firebase-config.js",
  "manifest.webmanifest", "icon-192.png", "icon-512.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
// Ưu tiên bản mới từ mạng, mất mạng thì dùng bản đã lưu. Không đụng vào yêu cầu tới Google/Firebase.
self.addEventListener("fetch", e => {
  const r = e.request;
  if (r.method !== "GET" || new URL(r.url).origin !== location.origin) return;
  e.respondWith(fetch(r).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(r, copy)); }
    return res;
  }).catch(() => caches.match(r).then(m => m || caches.match("index.html"))));
});

// Bấm vào thông báo thì đưa cửa sổ app lên trước (hoặc mở app nếu đã đóng)
self.addEventListener("notificationclick", e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true })
    .then(cs => cs.length ? cs[0].focus() : self.clients.openWindow("./")));
});
