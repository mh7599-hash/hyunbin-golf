/* 현빈미연일 골프 — GitHub Pages PWA 서비스 워커
   - 정적 자산(매니페스트·아이콘·앱 셸)만 캐시
   - index.html(문서 이동)은 네트워크 우선, 오프라인일 때만 캐시 폴백
   - Apps Script API(script.google.com / googleusercontent.com)와 모든 POST는 절대 캐시하지 않음 (항상 네트워크) */
const CACHE = 'hyunbin-golf-pwa-v1';
const SHELL = ['./index.html', './manifest.json', './icon-192.png', './icon-512.png'];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(SHELL))
      .catch(() => {})
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function isApiRequest(url) {
  return url.hostname === 'script.google.com' ||
         url.hostname === 'script.googleusercontent.com' ||
         url.hostname.endsWith('.googleusercontent.com');
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  let url;
  try { url = new URL(req.url); } catch (err) { return; }

  // API(읽기 getState·쓰기 applyOps) 및 모든 POST/PUT 등은 서비스 워커를 거치지 않고 항상 네트워크로
  if (req.method !== 'GET') return;
  if (isApiRequest(url)) return;
  if (url.origin !== self.location.origin) return;

  // 문서 이동: 네트워크 우선 → 실패 시 캐시 폴백
  if (req.mode === 'navigate' || req.destination === 'document') {
    e.respondWith(
      fetch(req).then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put('./index.html', copy)).catch(() => {});
        }
        return res;
      }).catch(() => caches.match('./index.html').then((r) => r || caches.match('./')))
    );
    return;
  }

  // 정적 자산: 캐시 우선 + 백그라운드 갱신
  e.respondWith(
    caches.match(req).then((cached) => {
      const network = fetch(req).then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
        }
        return res;
      }).catch(() => cached);
      return cached || network;
    })
  );
});
