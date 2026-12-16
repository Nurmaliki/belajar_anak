/* Service worker for Dunia Pintar 3D — installable + offline play. */
'use strict';

/**
 * Bump this whenever the cached shell or its assets change.
 *
 * `activate` deletes every cache whose name differs, so a stale shell cannot
 * outlive a release. It sat at `v1` through several releases in which the game
 * gained three activities and a sixth area, which meant a returning child
 * could keep running the old shell from cache.
 *
 * `v3`: the narration MP3s were re-recorded (ElevenLabs voices) but keep their
 * filenames, and this worker serves `/audio/` cache-first — so without a new
 * name a child who had played before would keep hearing the old recordings
 * forever.
 */
const CACHE_NAME = 'dunia-pintar-v3';

/** Sets of static assets that never change across releases (hashed / immutable). */
const STATIC_ASSETS = [
	'/', // shell
	'/manifest.webmanifest',
	'/icon-192.png',
	'/icon-256.png',
	'/icon-512.png',
	'/favicon.svg'
];

self.addEventListener('install', (event) => {
	event.waitUntil(
		caches
			.open(CACHE_NAME)
			.then((cache) => cache.addAll(STATIC_ASSETS))
			.then(() => self.skipWaiting())
	);
});

self.addEventListener('activate', (event) => {
	event.waitUntil(
		caches
			.keys()
			.then((keys) =>
				Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
			)
			.then(() => self.clients.claim())
	);
});

self.addEventListener('fetch', (event) => {
	const url = new URL(event.request.url);
	if (event.request.method !== 'GET') return;
	if (url.origin !== self.location.origin) return;

	// Audio + immutable hashed build assets: cache-first.
	const path = url.pathname;
	const isAudio = path.startsWith('/audio/');
	const isImmutable = path.startsWith('/_app/immutable/');

	// Never cache navigation/SSR responses; keep the shell fresh (network-first).
	if (event.request.mode === 'navigate') {
		event.respondWith(
			fetch(event.request)
				.then((res) => {
					const copy = res.clone();
					caches.open(CACHE_NAME).then((c) => c.put('/', copy));
					return res;
				})
				.catch(() => caches.match('/'))
		);
		return;
	}

	if (isAudio || isImmutable) {
		event.respondWith(
			caches.match(event.request).then((hit) => {
				if (hit) return hit;
				return fetch(event.request).then((res) => {
					if (res.ok) {
						const copy = res.clone();
						caches.open(CACHE_NAME).then((c) => c.put(event.request, copy));
					}
					return res;
				});
			})
		);
	}
});
