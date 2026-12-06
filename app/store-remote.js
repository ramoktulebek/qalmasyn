// Хранилище данных: РАБОЧИЙ режим (сервер Supabase).
// Включается, если в config.js заданы supabaseUrl и supabaseAnonKey.
// Демо можно открыть принудительно ссылкой с ?demo, вернуться — ?live.
(function () {
  const cfg = window.QALMASYN_CONFIG || {};
  const params = new URLSearchParams(location.search);
  if (params.has('demo')) sessionStorage.setItem('qalmasyn_force_demo', '1');
  if (params.has('live')) sessionStorage.removeItem('qalmasyn_force_demo');
  const forceDemo = sessionStorage.getItem('qalmasyn_force_demo') === '1';

  if (!cfg.supabaseUrl || !cfg.supabaseAnonKey || forceDemo) return; // остаётся демо (store.js)
  // Полная библиотека Supabase (218 КБ) нужна только панели заведения: вход, фото, таблицы.
  // Витрине покупателя хватает вызовов rpc — их шлём сами (lite ниже), и страница открывается на секунду быстрее.
  const wantsFull = Boolean(document.querySelector('script[src*="supabase-js"]'));
  if (wantsFull && !window.supabase) {
    console.error('Не загрузилась библиотека Supabase — проверьте интернет');
    return;
  }

  const demo = window.Store;                 // берём оттуда справочники и CONFIG
  const CONFIG = demo.CONFIG;                // тот же объект: UI.discount видит обновлённый сбор
  const API = cfg.supabaseUrl.replace(/\/+$/, '');
  const lite = {
    // То же, что supabase.rpc(): POST /rest/v1/rpc/имя, ответ { data, error }
    async rpc(fn, args = {}) {
      try {
        const r = await fetch(`${API}/rest/v1/rpc/${fn}`, {
          method: 'POST',
          headers: { apikey: cfg.supabaseAnonKey, Authorization: `Bearer ${cfg.supabaseAnonKey}`, 'Content-Type': 'application/json' },
          body: JSON.stringify(args),
        });
        const text = await r.text();
        let body = null;
        try { body = text ? JSON.parse(text) : null; } catch (e) { body = { message: text }; }
        return r.ok ? { data: body, error: null } : { data: null, error: body || { message: `HTTP ${r.status}` } };
      } catch (e) {
        return { data: null, error: { message: 'Failed to fetch' } };
      }
    },
  };
  const sb = window.supabase ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey) : lite;
  const TOKENS_KEY = 'qalmasyn_booking_tokens';
  const POLL_MS = 15000;

  const cache = { venues: [], offers: [], bookings: [], my: [], session: null };
  const listeners = new Set();
  const emit = () => listeners.forEach((fn) => fn());
  let kind = null;      // 'buyer' | 'partner'
  let pollTimer = null;

  // ===== Преобразование строк базы в объекты приложения =====
  const hhmm = (t) => String(t || '').slice(0, 5);
  const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Aqtau' }).format(new Date());
  const mapVenue = (r) => ({
    id: r.id, name: r.name, type: r.type, district: r.district, address: r.address,
    emoji: r.emoji, rating: r.rating == null ? null : Number(r.rating), active: r.is_active ?? true,
    photo: r.photo || null, phone: r.phone || null, about: r.about || '',
    vtColor: r.vt_color || null, vtSlogan: r.vt_slogan || '', vtPhoto: r.vt_photo || null,   // «Моя витрина»
    lat: r.lat == null ? null : Number(r.lat), lng: r.lng == null ? null : Number(r.lng),
  });
  const mapOffer = (r) => ({
    id: r.id, venueId: r.venue_id, category: r.category, description: r.description || '',
    qty: r.qty, price: r.price, oldPrice: r.old_price,
    pickupFrom: hhmm(r.pickup_from), pickupTo: hhmm(r.pickup_to), booked: r.booked || 0,
    photo: r.photo || null, title: r.title || '',
  });
  const mapBooking = (r) => ({
    id: r.id, code: r.code, offerId: r.offer_id, venueId: r.venue_id, name: r.name, phone: r.phone,
    fee: r.fee, status: r.status, createdAt: Date.parse(r.created_at),
    pickedAt: r.picked_at ? Date.parse(r.picked_at) : null, qty: r.qty || 1,
  });

  // Понятные коды ошибок из сообщений базы
  const KNOWN = ['sold_out', 'limit', 'bad_name', 'bad_phone', 'not_found', 'discount_too_small',
    'qty_below_booked', 'not_allowed', 'has_bookings', 'photo_path', 'blocked', 'too_early', 'too_many', 'not_enough', 'bad_qty'];
  function toError(e) {
    const msg = (e && (e.message || e.error_description || e.msg)) || String(e);
    if (/invalid login credentials/i.test(msg)) return new Error('bad_login');
    if (/email not confirmed/i.test(msg)) return new Error('email_not_confirmed');
    if (/already registered|already been registered/i.test(msg)) return new Error('email_taken');
    if (/password should be/i.test(msg)) return new Error('weak_password');
    if (/foreign key/i.test(msg)) return new Error('has_bookings');
    if (/failed to fetch|network/i.test(msg)) return new Error('network');
    if (/exceeded the maximum allowed size|payload too large/i.test(msg)) return new Error('too_big');
    if (/vt_(color|slogan|photo)/.test(msg)) return new Error('vt_missing');   // vitrina.sql ещё не запущен
    const code = KNOWN.find((k) => msg.includes(k));
    const err = new Error(code || 'server');
    err.details = msg;
    return err;
  }
  const check = ({ data, error }) => { if (error) throw toError(error); return data; };

  // ===== Токены броней покупателя (хранятся на его телефоне) =====
  const myTokens = () => { try { return JSON.parse(localStorage.getItem(TOKENS_KEY)) || []; } catch (e) { return []; } };
  const saveTokens = (list) => localStorage.setItem(TOKENS_KEY, JSON.stringify(list.slice(-50)));

  // ===== Загрузка =====
  async function loadSettings() {
    const s = check(await sb.rpc('app_settings'));
    CONFIG.buyerFee = Number(s.buyer_fee);
    CONFIG.minDiscount = Number(s.min_discount);
    CONFIG.telegramBot = s.telegram_bot || null;   // имя бота для «🔔 Сообщить в Telegram»
    CONFIG.pushKey = s.push_key || null;           // публичный ключ push: есть — кнопка «Уведомления на телефон»
  }

  async function loadBuyer() {
    const [venues, offers] = await Promise.all([sb.rpc('public_venues'), sb.rpc('public_offers')]);
    cache.venues = check(venues).map(mapVenue);
    cache.offers = check(offers).map(mapOffer);

    const tokens = myTokens().map((t) => t.token);
    if (tokens.length) {
      const rows = check(await sb.rpc('my_bookings', { p_tokens: tokens }));
      cache.my = rows.map((r) => ({
        ...mapBooking(r), token: r.token,
        // снимок пакета и заведения: бронь видна, даже если пакет уже снят с витрины
        offer: { category: r.category, title: r.title || '', price: r.price, oldPrice: r.old_price, pickupFrom: r.pickup_from, pickupTo: r.pickup_to },
        venue: { name: r.venue_name, address: r.venue_address },
      }));
    } else {
      cache.my = [];
    }
  }

  async function loadPartner() {
    const { data } = await sb.auth.getSession();
    const user = data.session?.user;
    if (!user) { cache.session = null; cache.venues = []; cache.offers = []; cache.bookings = []; return; }

    const cols = 'id,name,type,district,address,emoji,rating,is_active,photo,phone';
    let res = await sb.from('venues').select(cols + ',lat,lng,about,vt_color,vt_slogan,vt_photo').eq('owner_id', user.id).limit(1);
    // база ещё без колонок «Моя витрина» (vitrina.sql не запущен)
    if (res.error && /vt_/.test(res.error.message || '')) {
      res = await sb.from('venues').select(cols + ',lat,lng,about').eq('owner_id', user.id).limit(1);
    }
    // база ещё без колонки «о себе» (venue_about.sql не запущен)
    if (res.error && /about/.test(res.error.message || '')) {
      res = await sb.from('venues').select(cols + ',lat,lng').eq('owner_id', user.id).limit(1);
    }
    // база ещё без колонок карты (schema.sql не перезапущен) — работаем без точки
    if (res.error && /lat|lng/.test(res.error.message || '')) {
      res = await sb.from('venues').select(cols).eq('owner_id', user.id).limit(1);
    }
    const venues = check(res);
    if (!venues.length) { cache.session = { venueId: null, email: user.email }; return; }

    const v = mapVenue(venues[0]);
    cache.venues = [v];
    cache.session = { venueId: v.id, active: v.active, email: user.email };

    const day = today();
    const bq = (cols) => sb.from('bookings').select(cols)
      .eq('venue_id', v.id).eq('day', day).order('created_at', { ascending: false });
    const BCOLS = 'id,code,offer_id,venue_id,name,phone,fee,status,created_at,picked_at';
    let [offers, bookings] = await Promise.all([
      sb.from('offers').select('*').eq('venue_id', v.id).eq('day', day).order('created_at'),
      bq(BCOLS + ',qty'),
    ]);
    // база ещё без колонки «количество» (booking_qty.sql не запущен)
    if (bookings.error && /qty/.test(bookings.error.message || '')) bookings = await bq(BCOLS);
    cache.bookings = check(bookings).map(mapBooking);
    cache.offers = check(offers).map((r) => {
      const o = mapOffer(r);
      o.booked = cache.bookings.filter((b) => b.offerId === o.id && b.status !== 'cancelled').reduce((s, b) => s + b.qty, 0);
      return o;
    });
  }

  // Последние данные витрины храним на телефоне: при следующем открытии пакеты видны сразу,
  // а свежие с сервера подменяют их через долю секунды. Снимок берём только за сегодня и не старше 3 часов.
  const SNAP_KEY = 'bb_snapshot_v1';
  const SNAP_MAX = 3 * 3600 * 1000;
  function saveSnap() {
    try {
      localStorage.setItem(SNAP_KEY, JSON.stringify({
        at: Date.now(), day: today(), venues: cache.venues, offers: cache.offers, my: cache.my,
        cfg: { buyerFee: CONFIG.buyerFee, minDiscount: CONFIG.minDiscount, telegramBot: CONFIG.telegramBot, pushKey: CONFIG.pushKey },
      }));
    } catch (e) { /* память переполнена — просто без снимка */ }
  }
  function loadSnap() {
    try {
      const s = JSON.parse(localStorage.getItem(SNAP_KEY));
      if (!s || s.day !== today() || Date.now() - s.at > SNAP_MAX) return false;
      cache.venues = s.venues || [];
      cache.offers = s.offers || [];
      cache.my = s.my || [];
      Object.assign(CONFIG, s.cfg || {});
      return true;
    } catch (e) { return false; }
  }

  // Экран перерисовываем, только если данные правда изменились: опрос раз в 15 секунд не дёргает страницу зря
  let lastSig = '';
  const sig = () => JSON.stringify([cache.venues, cache.offers, cache.my, cache.bookings, cache.session]);
  function emitIfChanged() {
    const now = sig();
    if (now === lastSig) return;
    lastSig = now;
    if (kind === 'buyer') saveSnap();
    emit();
  }
  async function refresh() {
    if (kind === 'buyer') await loadBuyer();
    if (kind === 'partner') await loadPartner();
    emitIfChanged();
  }

  function startPolling() {
    clearInterval(pollTimer);
    pollTimer = setInterval(() => { if (!document.hidden) refresh().catch(() => {}); }, POLL_MS);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh().catch(() => {}); });
  }

  const offer = (id) => cache.offers.find((o) => o.id === id);
  const PHOTO_BASE = cfg.supabaseUrl.replace(/\/+$/, '') + '/storage/v1/object/public/photos/';
  const available = (o) => Math.max(0, o.qty - (o.booked || 0));

  window.Store = {
    CONFIG,
    CATEGORIES: demo.CATEGORIES,
    TYPES: demo.TYPES,
    TYPE_DEFAULTS: demo.TYPE_DEFAULTS,
    mode: 'live',

    // Экран вызывает один раз: Store.start('buyer') или Store.start('partner')
    async start(pageKind) {
      kind = pageKind;
      if (kind === 'buyer' && loadSnap()) { lastSig = sig(); emit(); }   // сразу показываем прошлые данные
      // Настройки и пакеты покупателя грузим одновременно, а не по очереди
      const settings = loadSettings();
      await Promise.all([settings, kind === 'buyer' ? loadBuyer() : settings.then(loadPartner)]);
      lastSig = '';   // после старта экран обновляем всегда (свежие настройки, сбор)
      emitIfChanged();
      startPolling();
    },
    refresh,
    subscribe: (fn) => listeners.add(fn),

    // Push-уведомления «Новые пакеты»: venue — id заведения или 'all'
    pushSave: async (endpoint, p256dh, auth, venue, lang) => check(await sb.rpc('push_subscribe', {
      p_endpoint: endpoint, p_p256dh: p256dh, p_auth: auth, p_venue: venue, p_lang: lang,
    })),
    pushRemove: async (endpoint, venue) => check(await sb.rpc('push_unsubscribe', {
      p_endpoint: endpoint, p_venue: venue || null,
    })),
    // Push заведению о бронях (нужен вход в кабинет: сервер берёт заведение владельца)
    pushPartnerSave: async (endpoint, p256dh, auth, lang) => check(await sb.rpc('push_partner_subscribe', {
      p_endpoint: endpoint, p_p256dh: p256dh, p_auth: auth, p_lang: lang,
    })),
    pushPartnerRemove: async (endpoint) => check(await sb.rpc('push_partner_unsubscribe', { p_endpoint: endpoint })),

    // Заведения
    venues: () => cache.venues,
    venue: (id) => cache.venues.find((v) => v.id === id),

    // Пакеты
    offers: () => cache.offers,
    offersOf: (venueId) => cache.offers.filter((o) => o.venueId === venueId),
    offer,
    available,
    bookedCount: (o) => o.booked || 0,
    buyerPrice: (o) => o.price + CONFIG.buyerFee,
    maxVenuePrice: (oldPrice) => Math.floor((oldPrice * (1 - CONFIG.minDiscount) - CONFIG.buyerFee) / 10) * 10,

    async saveOffer(data) {
      const row = {
        category: data.category, description: data.description, qty: data.qty,
        price: data.price, old_price: data.oldPrice, pickup_from: data.pickupFrom, pickup_to: data.pickupTo,
        photo: data.photo || null, title: data.title || null,
      };
      const save = (r) => (data.id ? sb.from('offers').update(r).eq('id', data.id) : sb.from('offers').insert({ ...r, venue_id: data.venueId }));
      let res = await save(row);
      // база ещё без колонки «название» (offer_title.sql не запущен) — сохраняем без него
      if (res.error && /title/.test(res.error.message || '')) { delete row.title; res = await save(row); }
      check(res);
      await refresh();
    },
    async removeOffer(id) {
      const o = offer(id);
      if (o && o.booked) throw new Error('has_bookings');
      const r = await sb.rpc('remove_offer', { p_id: id });
      // база ещё без функции remove_offer — удаляем напрямую, как раньше
      if (r.error && /remove_offer|PGRST202/i.test(`${r.error.code} ${r.error.message}`)) check(await sb.from('offers').delete().eq('id', id));
      else check(r);
      await refresh();
    },

    // ===== Фото =====
    async uploadPhoto(venueId, file) {
      const blob = await UI.compressImage(file);
      const path = `${venueId}/${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}.jpg`;
      check(await sb.storage.from('photos').upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' }));
      return path;
    },
    photoUrl: (photo) => (!photo ? null : photo.startsWith('data:') ? photo : PHOTO_BASE + photo),
    // patch: { photo } и/или { lat, lng } — меняются только переданные поля
    async saveVenue(id, patch) {
      const cur = cache.venues.find((v) => v.id === id) || {};
      const old = cur.photo;
      const oldVt = cur.vtPhoto;
      const row = {};
      if ('photo' in patch) row.photo = patch.photo || null;
      if ('lat' in patch) { row.lat = patch.lat; row.lng = patch.lng; }
      ['name', 'type', 'district', 'address', 'phone', 'emoji', 'about'].forEach((k) => { if (k in patch) row[k] = patch[k]; }); // данные заведения
      if ('vtColor' in patch) row.vt_color = patch.vtColor || null;     // «Моя витрина»
      if ('vtSlogan' in patch) row.vt_slogan = patch.vtSlogan || null;
      if ('vtPhoto' in patch) row.vt_photo = patch.vtPhoto || null;
      check(await sb.from('venues').update(row).eq('id', id));
      // старое фото витрины больше не нужно
      if ('vtPhoto' in patch && oldVt && oldVt !== patch.vtPhoto && oldVt !== (row.photo || old)) {
        sb.storage.from('photos').remove([oldVt]).catch(() => {});
      }
      // старое фото больше не нужно (если его не использует пакет)
      if ('photo' in patch && old && old !== patch.photo && !cache.offers.some((o) => o.photo === old)) {
        sb.storage.from('photos').remove([old]).catch(() => {});
      }
      await refresh();
    },

    // Брони
    booking: (id) => cache.bookings.find((b) => b.id === id),
    bookingsOf: () => cache.bookings,
    findByCode(venueId, input) {
      const digits = String(input).replace(/\D/g, '');
      if (digits.length < 3 || digits.length > 4) return null;
      return cache.bookings.find((b) => b.code === 'Q-' + digits) || null;
    },
    async book(offerId, { name, phone, qty = 1 }) {
      // p_qty шлём только когда пакетов больше одного: так бронь работает и до запуска booking_qty.sql
      const args = { p_offer_id: offerId, p_name: name, p_phone: phone, ...(qty > 1 ? { p_qty: qty } : {}) };
      const r = check(await sb.rpc('book_offer', args));
      saveTokens([...myTokens(), { id: r.id, token: r.token }]);
      await refresh();
      return { id: r.id, code: r.code, fee: r.fee, qty: r.qty || 1, offerId: r.offer_id, venueId: r.venue_id };
    },
    async cancel(id) {
      const t = myTokens().find((x) => x.id === id);
      if (t) check(await sb.rpc('cancel_booking', { p_token: t.token }));
      await refresh();
    },
    async pickUp(id) {
      check(await sb.rpc('pick_up_booking', { p_id: id }));
      await refresh();
    },
    // Отчёт за месяц ('2026-12'): все брони заведения с ценами пакетов
    async report(venueId, month) {
      const [y, m] = month.split('-').map(Number);
      const next = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, '0')}-01`;
      const rows = [];
      let cols = 'code,day,status,created_at,picked_at,qty,offer:offers(price,old_price,category)';
      for (let from = 0; ; from += 1000) {   // сервер отдаёт не больше 1000 строк за раз
        const get = () => sb.from('bookings').select(cols)
          .eq('venue_id', venueId).gte('day', `${month}-01`).lt('day', next)
          .order('day').order('created_at').range(from, from + 999);
        let res = await get();
        if (res.error && /qty/.test(res.error.message || '')) { cols = cols.replace(',qty', ''); res = await get(); }
        const page = check(res);
        rows.push(...page);
        if (page.length < 1000) break;
      }
      return rows.map((r) => ({
        day: r.day, code: r.code, status: r.status, category: (r.offer && r.offer.category) || 'mixed',
        qty: r.qty || 1,
        // суммы за всю бронь (пакетов может быть несколько)
        price: ((r.offer && r.offer.price) || 0) * (r.qty || 1), oldPrice: ((r.offer && r.offer.old_price) || 0) * (r.qty || 1),
        createdAt: Date.parse(r.created_at), pickedAt: r.picked_at ? Date.parse(r.picked_at) : null,
      }));
    },
    pickupEnded: demo.pickupEnded,
    async markNoShow(id) {
      check(await sb.rpc('mark_no_show', { p_id: id }));
      await refresh();
    },
    myBookings: () => cache.my,

    profile: demo.profile,
    saveProfile: demo.saveProfile,
    normalizePhone: demo.normalizePhone,

    // ===== Вход заведения: почта + пароль =====
    session: () => cache.session,
    async login({ email, password }) {
      check(await sb.auth.signInWithPassword({ email, password }));
      await refresh();
    },
    async register({ email, password, name, type, district, address, phone }) {
      const emoji = (demo.TYPE_DEFAULTS[type] || demo.TYPE_DEFAULTS['Другое']).emoji;
      const data = check(await sb.auth.signUp({
        email, password,
        options: {
          data: { venue_name: name, venue_type: type, district, address, emoji, phone },
          emailRedirectTo: location.origin + location.pathname,
        },
      }));
      if (!data.session) return { needsConfirm: true };
      await refresh();
      return { venueId: cache.session?.venueId };
    },
    async logout() {
      await sb.auth.signOut();
      await refresh();
    },
    reset() {},
  };
})();
