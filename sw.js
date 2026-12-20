/* 현빈미연일 골프 — GitHub Pages PWA 서비스 워커 (v51: assets/ 이미지·음성 분리 대응)
   - 정적 자산(매니페스트·아이콘·앱 셸·assets/ 이미지)만 캐시
   - index.html(문서 이동)은 네트워크 우선, 오프라인일 때만 캐시 폴백
   - assets/ 정적 자산은 캐시 우선 + 백그라운드 갱신 → 재방문 시 네트워크 대기 0
   - Range 요청(오디오 스트리밍)은 부분 응답이 캐시를 오염시키지 않도록 그대로 통과
   - Apps Script API(script.google.com / googleusercontent.com)와 모든 POST는 절대 캐시하지 않음 (항상 네트워크) */
const CACHE = 'hyunbin-golf-pwa-v2';
const SHELL = [
  './index.html', './manifest.json', './icon-192.png', './icon-512.png',
  './assets/img/club-pano.jpg', './assets/img/club-thumb.jpg', './assets/img/club-bg.jpg',
  './assets/img/av-c1.jpg', './assets/img/av-c2.jpg', './assets/img/av-c3.jpg', './assets/img/av-c4.jpg', './assets/img/av-c5.jpg',
  './assets/img/av-m1.jpg', './assets/img/av-m6.jpg', './assets/img/av-f1.jpg'
];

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
  // Range 요청(오디오 등)은 부분 응답(206)을 캐시에 넣지 않도록 그대로 네트워크로
  if (req.headers.get('range')) return;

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

  // 정적 자산(assets/ 이미지·아이콘·매니페스트 등): 캐시 우선 + 백그라운드 갱신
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
