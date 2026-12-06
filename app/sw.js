// Service worker Bereke Box: сайт ставится на телефон как приложение и открывается быстрее.
//  • Страницы — сначала из сети (всегда свежие пакеты и цены), без сети — последняя сохранённая копия.
//  • Файлы с ?v=… (стили, скрипты, картинки) — из памяти телефона: при выкладке номер меняется, и
//    телефон сам скачивает новые.
//  • Запросы к базе (Supabase), карте, шрифтам и любые не-GET запросы не трогаем: они идут как обычно.
// Номер версии приходит из адреса (sw.js?v=…): pwa.js регистрирует его с тем же номером, что у сайта,
// поэтому после каждой выкладки старая память удаляется.
const VERSION = new URL(self.location.href).searchParams.get('v') || '0';
const CACHE = `bb-${VERSION}`;
const OFFLINE_HTML = `<!DOCTYPE html><html lang="ru"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>Bereke Box — нет интернета</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f6f8f4;color:#1b3b2b;
font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;text-align:center;padding:24px;box-sizing:border-box}
h1{font-size:22px;margin:16px 0 8px}p{margin:0 0 6px;color:#5a6b60}button{margin-top:18px;padding:12px 22px;border:0;
border-radius:999px;background:#e65c3a;color:#fff;font:inherit;font-weight:700}</style></head><body><div>
<img src="/img/logo.svg" width="72" height="72" alt="">
<h1>Нет интернета</h1><p>Проверьте связь и попробуйте ещё раз.</p><p>Интернет байланысын тексеріп, қайталап көріңіз.</p>
<button onclick="location.reload()">Обновить · Жаңарту</button></div></body></html>`;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(['/img/logo.svg'])).catch(() => {}));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith('bb-') && k !== CACHE).map((k) => caches.delete(k)));
    // Страница запрашивается из сети сразу, параллельно с запуском service worker — открывается быстрее
    if (self.registration.navigationPreload) await self.registration.navigationPreload.enable().catch(() => {});
    await self.clients.claim();
  })());
});

const isStatic = (url) => /\.(css|js|svg|png|jpe?g|webp|ico|woff2?)$/i.test(url.pathname);

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;           // база, карта, шрифты — мимо
  if (url.pathname.endsWith('/sw.js')) return;

  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const res = (await event.preloadResponse) || await fetch(req);
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(url.pathname, copy)).catch(() => {});
        }
        return res;
      } catch (e) {
        const cached = await caches.match(url.pathname)
          || (url.pathname.endsWith('/app/') ? await caches.match('/app/index.html') : null)
          || (url.pathname.endsWith('/app/index.html') ? await caches.match('/app/') : null);
        return cached || new Response(OFFLINE_HTML, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
      }
    })());
    return;
  }

  if (isStatic(url) && url.searchParams.has('v')) {
    // Файл с номером версии не меняется: берём из памяти, иначе скачиваем и запоминаем
    event.respondWith((async () => {
      const cached = await caches.match(req);
      if (cached) return cached;
      const res = await fetch(req);
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {}); }
      return res;
    })());
  }
  // всё остальное (файлы без ?v=, данные) — обычной загрузкой, без памяти
});

// ===== Push-уведомления: «Новые пакеты в …» =====
// Текст приходит зашифрованным от функции push (Supabase): { title, body, url, tag }.
self.addEventListener('push', (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch (e) { d = { body: event.data ? event.data.text() : '' }; }
  event.waitUntil(self.registration.showNotification(d.title || 'Bereke Box', {
    body: d.body || '',
    icon: '/img/icon-192.png',
    badge: '/img/badge-96.png',
    tag: d.tag || undefined,          // одно заведение — одно уведомление, новое заменяет старое
    renotify: Boolean(d.tag),
    data: { url: d.url || '/app/' },
  }));
});

// Нажали на уведомление → открываем витрину (или переключаем уже открытую вкладку/приложение)
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL((event.notification.data && event.notification.data.url) || '/app/', self.location.origin);
  if (target.origin !== self.location.origin) target.href = new URL('/app/', self.location.origin).href;
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const win = wins.find((w) => new URL(w.url).pathname.startsWith('/app/'));
    if (win) {
      await win.focus();
      if ('navigate' in win) return win.navigate(target.href).catch(() => {});
      return;
    }
    return self.clients.openWindow(target.href);
  })());
});
