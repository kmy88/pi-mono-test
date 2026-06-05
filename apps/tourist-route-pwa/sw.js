/* 관광 동선 플래너 - 서비스 워커 */
const CACHE = "trp-v1";
const SHELL = [
	"./",
	"./index.html",
	"./styles.css",
	"./app.js",
	"./manifest.webmanifest",
	"./icons/icon-192.png",
	"./icons/icon-512.png",
	"./icons/apple-touch-icon-180.png",
];

self.addEventListener("install", (e) => {
	e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
	e.waitUntil(
		caches
			.keys()
			.then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
			.then(() => self.clients.claim()),
	);
});

self.addEventListener("fetch", (e) => {
	const req = e.request;
	if (req.method !== "GET") return;
	const url = new URL(req.url);

	// 구글맵/외부 요청은 항상 네트워크 (캐시하지 않음)
	if (url.origin !== self.location.origin) return;

	// 앱 셸: 캐시 우선, 백그라운드 갱신
	e.respondWith(
		caches.match(req).then((cached) => {
			const network = fetch(req)
				.then((res) => {
					if (res && res.status === 200) {
						const copy = res.clone();
						caches.open(CACHE).then((c) => c.put(req, copy));
					}
					return res;
				})
				.catch(() => cached);
			return cached || network;
		}),
	);
});
