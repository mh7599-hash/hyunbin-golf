/* 현빈미연일 골프 — GitHub Pages PWA 서비스 워커 v15 (v64.2: 📲 상단 1탭 QR · 누적 회비 날짜별 합산 · m:/h: 덮어쓰기·삭제 보호 · sd 가드 유지 · Cache-First)
   - 앱 셸(index.html)·매니페스트·아이콘·assets/(이미지·음성·courses.json) 모두 Cache-First + 백그라운드 갱신
   - 첫 방문: 네트워크에서 받아 캐시에 저장 / 재방문: 캐시 즉시 응답 후 조용히 최신본으로 갱신(Stale-While-Revalidate)
   - Range 요청(오디오 스트리밍)은 부분 응답(206)이 캐시를 오염시키지 않도록 그대로 통과
   - Apps Script API(script.google.com / googleusercontent.com)와 모든 POST는 절대 캐시하지 않음 (항상 네트워크) */
const CACHE = 'hyunbin-golf-pwa-v15';
const SHELL = [
  './', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png',
  './assets/courses.json',
  './assets/course-pars.json',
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

/* 백그라운드 갱신: 응답을 화면에 보낸 뒤 조용히 최신본을 받아 같은 키로 캐시 갱신 */
function revalidate(req, cacheKey) {
  return fetch(req).then((res) => {
    if (res && res.ok && res.status === 200) {
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put(cacheKey, copy)).catch(() => {});
    }
    return res;
  }).catch(() => null);
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  let url;
  try { url = new URL(req.url); } catch (err) { return; }

  // API(읽기 getState·쓰기 applyOps) 및 모든 POST/PUT 등은 항상 네트워크로
  if (req.method !== 'GET') return;
  if (isApiRequest(url)) return;
  if (url.origin !== self.location.origin) return;
  // Range 요청(오디오 스트리밍)은 캐시하지 않고 원본 그대로
  if (req.headers.get('range')) return;

  // 문서 이동(index.html·'/'·?쿼리) → Cache-First 즉시 응답 + 백그라운드 갱신
  if (req.mode === 'navigate' || req.destination === 'document') {
    const key = './index.html';
    e.respondWith(
      caches.open(CACHE).then((c) => c.match(key)).then((cached) => {
        const network = revalidate(req, key);
        if (cached) {
          e.waitUntil(network);
          return cached;
        }
        return network.then((res) => res || caches.match('./').then((r) => r || new Response('오프라인 상태예요', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } })));
      })
    );
    return;
  }

  // 앱 셸·이미지·음성·courses.json 등 같은 출처 정적 자원 → Cache-First + 백그라운드 갱신
  e.respondWith(
    caches.open(CACHE).then((c) => c.match(req, { ignoreSearch: false })).then((cached) => {
      const network = revalidate(req, req);
      if (cached) {
        e.waitUntil(network);
        return cached;
      }
      return network.then((res) => res || new Response('', { status: 504, statusText: 'Offline' }));
    })
  );
});
