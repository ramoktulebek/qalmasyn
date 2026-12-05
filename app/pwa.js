// Bereke Box как приложение на телефоне (PWA).
//  1) Регистрирует sw.js с тем же номером версии, что у этого файла (pwa.js?v=…).
//  2) Показывает плашку «Установить»: на Android/Chrome — настоящая кнопка установки,
//     на iPhone в Safari — подсказка «Поделиться → На экран „Домой“».
//     Плашка только на витрине и в кабинете заведения, не раньше чем через 8 секунд,
//     «Не сейчас» прячет её на 14 дней, после установки — навсегда.
//  3) window.BBPush — включить/выключить push-уведомления «Новые пакеты» (кнопки рисует buyer.js).
(function () {
  const me = document.currentScript;
  const VERSION = (me && new URL(me.src, location.href).searchParams.get('v')) || '0';
  const local = /^(127\.0\.0\.1|localhost)$/.test(location.hostname);

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || local)) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register(`sw.js?v=${VERSION}`, { scope: './' }).catch(() => {});
    });
  }

  const T = (ru, kk) => (window.L ? window.L(ru, kk) : ru);
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const ua = navigator.userAgent;
  const iOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const iosSafari = iOS && /Safari\//.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS|YaBrowser|GSA\//.test(ua);

  // ===== Push-уведомления: подписка этого телефона =====
  // Публичный ключ приходит с сервера (Store.CONFIG.pushKey). У телефона одна push-подписка на весь сайт,
  // а на сервере два списка: покупатель («Новые пакеты», заведения или 'all') и заведение («Брони»).
  // Здесь помним, что включено, — чтобы кнопки сразу показывали состояние. Подписку браузера удаляем,
  // только когда выключено и то и другое.
  const PUSH_LIST = 'bb_push_venues';
  const PUSH_PARTNER = 'bb_push_partner';
  const fromB64u = (s) => {
    const t = s.replace(/-/g, '+').replace(/_/g, '/');
    return Uint8Array.from(atob(t + '='.repeat((4 - (t.length % 4)) % 4)), (c) => c.charCodeAt(0));
  };
  const sameBytes = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
  const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ничего */ } return v; };
  const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } };
  const saveList = (list) => store(PUSH_LIST, list || []);
  const fail = (code) => { const e = new Error(code); e.code = code; return e; };
  async function swReg() {
    const reg = await navigator.serviceWorker.getRegistration('./')
      || await navigator.serviceWorker.register(`sw.js?v=${VERSION}`, { scope: './' });
    await navigator.serviceWorker.ready;
    return reg;
  }
  // Разрешение + подписка браузера (общая для покупателя и заведения)
  async function pushSub(saveFn) {
    const Store = window.Store;
    const pub = Store && Store.CONFIG && Store.CONFIG.pushKey;
    if (!window.BBPush.supported()) throw fail(iOS ? 'ios_install' : 'unsupported');
    if (window.BBPush.needsInstall()) throw fail('ios_install');
    if (!pub || !saveFn) throw fail('off');
    if (Notification.permission === 'denied') throw fail('denied');
    if (Notification.permission !== 'granted' && await Notification.requestPermission() !== 'granted') throw fail('denied');
    const reg = await swReg();
    const want = fromB64u(pub);
    let sub = await reg.pushManager.getSubscription();
    const had = sub && sub.options && sub.options.applicationServerKey;
    if (sub && had && !sameBytes(new Uint8Array(had), want)) { await sub.unsubscribe().catch(() => {}); sub = null; }
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: want });
    return sub.toJSON();
  }
  async function currentSub() {
    const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration('./') : null;
    return reg ? reg.pushManager.getSubscription() : null;
  }
  async function dropIfUnused(sub) {
    if (sub && !window.BBPush.list().length && !window.BBPush.partnerOn()) await sub.unsubscribe().catch(() => {});
  }
  window.BBPush = {
    // браузер умеет push (в Telegram и других встроенных браузерах — обычно нет)
    supported: () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window,
    // на iPhone push работает только в установленном приложении (с экрана «Домой»)
    needsInstall: () => iOS && !standalone,
    iosSafari: () => iosSafari,
    list: () => read(PUSH_LIST, []),
    has: (key) => window.BBPush.list().includes(key),
    partnerOn: () => read(PUSH_PARTNER, false) === true,

    // Покупатель: «Новые пакеты» (key — id заведения или 'all')
    async enable(key) {
      const j = await pushSub(window.Store && window.Store.pushSave);
      const res = await window.Store.pushSave(j.endpoint, j.keys.p256dh, j.keys.auth, key, window.LANG || 'ru');
      return saveList(res && res.venues);
    },
    async disable(key) {
      const sub = await currentSub();
      if (!sub || !window.Store || !window.Store.pushRemove) return saveList([]);
      const res = await window.Store.pushRemove(sub.endpoint, key);
      const left = saveList((res && res.venues) || []);
      await dropIfUnused(sub);
      return left;
    },

    // Заведение: «Новая бронь», «Бронь отменена», «Заведение включено»
    async enablePartner() {
      const j = await pushSub(window.Store && window.Store.pushPartnerSave);
      await window.Store.pushPartnerSave(j.endpoint, j.keys.p256dh, j.keys.auth, window.LANG || 'ru');
      return store(PUSH_PARTNER, true);
    },
    async disablePartner() {
      const sub = await currentSub();
      store(PUSH_PARTNER, false);
      if (sub && window.Store && window.Store.pushPartnerRemove) await window.Store.pushPartnerRemove(sub.endpoint);
      await dropIfUnused(sub);
      return false;
    },

    // если уведомления запретили в настройках или подписка пропала — забываем, что было включено
    async sync() {
      if (!window.BBPush.supported() || (!window.BBPush.list().length && !window.BBPush.partnerOn())) return window.BBPush.list();
      const sub = Notification.permission === 'granted' ? await currentSub() : null;
      if (!sub) { store(PUSH_PARTNER, false); return saveList([]); }
      return window.BBPush.list();
    },
  };

  if (standalone) return;

  const path = location.pathname;
  const isPartner = /partner\.html$/.test(path);
  const isShop = /\/app\/(index\.html)?$/.test(path);
  if (!isPartner && !isShop) return;

  const KEY = 'bb_install_hide_until';
  const hiddenUntil = () => { try { return Number(localStorage.getItem(KEY)) || 0; } catch (e) { return 0; } };
  const hideFor = (days) => { try { localStorage.setItem(KEY, String(Date.now() + days * 864e5)); } catch (e) { /* приватный режим */ } };
  if (hiddenUntil() > Date.now()) return;

  let deferred = null;
  let shown = false;
  let ready = false;                           // прошло 8 секунд
  setTimeout(() => { ready = true; maybeShow(); }, 8000);

  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; maybeShow(); });
  window.addEventListener('appinstalled', () => { hideFor(3650); remove(); });

  function maybeShow() {
    if (shown || !ready || hiddenUntil() > Date.now()) return;
    if (deferred) show('prompt');
    else if (iosSafari) show('ios');
  }

  const SHARE_ICON = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" style="vertical-align:-3px"><path d="M12 3v12M7 8l5-5 5 5M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  let el = null;
  function show(mode) {
    shown = true;
    const css = document.createElement('style');
    css.textContent = `
      .pwa-bar { position: fixed; left: 12px; right: 12px; z-index: 1000; bottom: calc(16px + env(safe-area-inset-bottom));
        max-width: 460px; margin: 0 auto; display: grid; grid-template-columns: 44px 1fr auto; gap: 12px; align-items: center;
        padding: 12px 12px 12px 14px; border-radius: 20px; background: #fff; color: var(--ink, #1b3b2b);
        box-shadow: 0 12px 34px rgba(27, 59, 43, .18); border: 1px solid var(--line, #e1e8d6);
        font-size: 14px; line-height: 1.35; animation: pwa-in .25s ease-out; }
      body.buyer .pwa-bar { bottom: calc(84px + env(safe-area-inset-bottom)); }
      @media (min-width: 960px) { body.buyer .pwa-bar { bottom: 24px; } }
      .pwa-bar img { width: 44px; height: 44px; border-radius: 12px; }
      .pwa-bar b { display: block; font-size: 15px; }
      .pwa-bar span { color: var(--muted, #5a6b60); }
      .pwa-bar__btns { display: flex; align-items: center; gap: 4px; }
      .pwa-bar__go { padding: 9px 14px; border: 0; border-radius: 999px; background: var(--green, #e65c3a); color: #fff;
        font: inherit; font-weight: 700; cursor: pointer; white-space: nowrap; }
      .pwa-bar__x { width: 32px; height: 32px; border: 0; border-radius: 50%; background: var(--bg, #ecf1e3);
        color: var(--muted, #5a6b60); font-size: 20px; line-height: 1; cursor: pointer; }
      @keyframes pwa-in { from { transform: translateY(12px); opacity: 0; } }
      @media (prefers-reduced-motion: reduce) { .pwa-bar { animation: none; } }`;
    document.head.appendChild(css);

    const title = isPartner ? T('Кабинет на телефоне', 'Кабинет телефонда') : T('Bereke Box на телефоне', 'Bereke Box телефонда');
    const text = mode === 'ios'
      ? T(`Нажмите ${SHARE_ICON} «Поделиться», затем «На экран „Домой“»`, `${SHARE_ICON} «Бөлісу» батырмасын басып, «Басты экранға» таңдаңыз`)
      : isPartner
        ? T('Брони и выдача — в одно касание', 'Броньдар мен беру — бір басумен')
        : T('Свежие пакеты — в одно касание', 'Жаңа пакеттер — бір басумен');
    const icon = isPartner ? '../img/icon-partner-192.png' : '../img/icon-192.png';

    el = document.createElement('div');
    el.className = 'pwa-bar';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', title);
    el.innerHTML = `<img src="${icon}" alt=""><div><b>${title}</b><span>${text}</span></div>
      <div class="pwa-bar__btns">${mode === 'prompt' ? `<button type="button" class="pwa-bar__go">${T('Установить', 'Орнату')}</button>` : ''}
      <button type="button" class="pwa-bar__x" aria-label="${T('Не сейчас', 'Қазір емес')}">×</button></div>`;
    document.body.appendChild(el);

    el.querySelector('.pwa-bar__x').addEventListener('click', () => { hideFor(14); remove(); });
    const go = el.querySelector('.pwa-bar__go');
    if (go) go.addEventListener('click', async () => {
      if (!deferred) return;
      deferred.prompt();
      const choice = await deferred.userChoice.catch(() => null);
      deferred = null;
      if (choice && choice.outcome === 'accepted') hideFor(3650); else hideFor(14);
      remove();
    });
  }

  function remove() { if (el) { el.remove(); el = null; } }
})();
