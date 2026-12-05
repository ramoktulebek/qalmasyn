// Хранилище данных: ДЕМО-режим.
// Всё живёт в localStorage этого браузера (одно устройство), есть демо-заведения.
// Рабочий режим с сервером — store-remote.js: он заменяет Store, если в config.js заданы ключи Supabase.
// Экраны (buyer.js, partner.js) работают только через Store и не зависят от режима.
(function () {
  const L = window.L || ((ru) => ru); // язык сайта — lang.js
  const KEY = 'qalmasyn_demo_v1';
  const MY_KEY = 'qalmasyn_my_bookings';
  const PROFILE_KEY = 'qalmasyn_profile';
  const SESSION_KEY = 'qalmasyn_partner_venue';
  const NOSHOW_KEY = 'qalmasyn_demo_noshows'; // неявки по номерам: живут дольше одного демо-дня

  const CONFIG = {
    city: 'Актау',
    // Модель: заведение ставит свою цену и получает её целиком на кассе (комиссия 0%).
    // Покупатель видит цену заведения + сервисный сбор и платит сбор при брони.
    // На старте сбора нет (0 ₸). В рабочем режиме значение приходит с сервера (app_buyer_fee).
    buyerFee: 0,       // сервисный сбор с покупателя за бронь, ₸
    regularFee: 200,   // обычный сбор после старта — показываем зачёркнутым, пока buyerFee = 0
    minDiscount: 0.5,  // цена для покупателя (со сбором) — минимум на 50% ниже обычной стоимости
    demoPin: '1234',   // PIN для входа заведений в демо
    maxBookingsPerPhone: 3, // активных броней в день на один номер
    maxNoShows: 2,     // после стольких «Не пришёл» за noShowDays номер не может бронировать
    noShowDays: 60,
  };

  const CATEGORIES = {
    bakery: { label: L('Выпечка', 'Тоқаштар'), emoji: '🥐' },
    meals: { label: L('Готовая еда', 'Дайын тағам'), emoji: '🍱' },
    sweets: { label: L('Десерты', 'Десерттер'), emoji: '🍰' },
    mixed: { label: L('Ассорти', 'Аралас'), emoji: '🛍️' },
  };

  const TYPES = ['Пекарня', 'Кофейня', 'Кондитерская', 'Кафе / столовая', 'Кулинария', 'Другое'];
  // Тип заведения хранится в базе по-русски, а показывается на языке сайта
  const TYPE_LABELS_KK = {
    'Пекарня': 'Наубайхана', 'Кофейня': 'Кофехана', 'Кондитерская': 'Кондитерлік',
    'Кафе / столовая': 'Кафе / асхана', 'Кулинария': 'Аспаздық дүкен', 'Другое': 'Басқа',
  };
  const typeLabel = (t) => L(t, TYPE_LABELS_KK[t] || t);
  const TYPE_DEFAULTS = {
    'Пекарня': { emoji: '🥐', category: 'bakery' },
    'Кофейня': { emoji: '☕', category: 'sweets' },
    'Кондитерская': { emoji: '🍰', category: 'sweets' },
    'Кафе / столовая': { emoji: '🍲', category: 'meals' },
    'Кулинария': { emoji: '🍱', category: 'meals' },
    'Другое': { emoji: '🛍️', category: 'mixed' },
  };

  // Условные заведения для демо
  const SEED_VENUES = [
    { id: 'v1', name: 'Пекарня в 14 мкр', type: 'Пекарня', district: '14 мкр', address: '14 мкр, дом 12', rating: 4.8, lat: 43.6515, lng: 51.1468, about: 'Круассаны и хлеб на закваске — печём каждое утро с 7:00', vtSlogan: 'Хлеб на закваске с 7:00' },
    { id: 'v2', name: 'Кулинария в 5 мкр', type: 'Кулинария', district: '5 мкр', address: '5 мкр, дом 3', rating: 4.7, lat: 43.6405, lng: 51.1612 },
    { id: 'v3', name: 'Кондитерская в 7 мкр', type: 'Кондитерская', district: '7 мкр', address: '7 мкр, дом 21', rating: 4.9, lat: 43.6448, lng: 51.1652, about: 'Торты и эклеры ручной работы' },
    { id: 'v4', name: 'Пекарня в 3 мкр', type: 'Пекарня', district: '3 мкр', address: '3 мкр, дом 8', rating: 4.5, lat: 43.638, lng: 51.1795 },
    { id: 'v5', name: 'Кофейня у набережной', type: 'Кофейня', district: '1 мкр', address: '1 мкр, набережная', rating: 4.6, lat: 43.6318, lng: 51.181, about: 'Кофе на зерне и десерты с видом на море' },
    { id: 'v6', name: 'Кафе в 12 мкр', type: 'Кафе / столовая', district: '12 мкр', address: '12 мкр, дом 40', rating: 4.4, lat: 43.6608, lng: 51.1508 },
  ];

  const SEED_OFFERS = [
    { venueId: 'v1', category: 'bakery', description: 'Круассаны, булочки, хлеб', price: 1200, oldPrice: 3500, qty: 5, pickupFrom: '20:30', pickupTo: '21:00' },
    { venueId: 'v2', category: 'meals', description: 'Салаты, горячее, гарниры', price: 1900, oldPrice: 5000, qty: 4, pickupFrom: '20:00', pickupTo: '20:45' },
    { venueId: 'v3', category: 'sweets', description: 'Пирожные и кусочки тортов', price: 2200, oldPrice: 6000, qty: 3, pickupFrom: '20:30', pickupTo: '21:00' },
    { venueId: 'v4', category: 'bakery', description: 'Хлеб, лепёшки, самса', price: 800, oldPrice: 2400, qty: 3, pickupFrom: '19:30', pickupTo: '20:00' },
    { venueId: 'v5', category: 'sweets', description: 'Десерты и сэндвичи', price: 1500, oldPrice: 4000, qty: 3, pickupFrom: '21:00', pickupTo: '21:30' },
    { venueId: 'v6', category: 'meals', description: 'Обед из остатков меню', price: 1700, oldPrice: 4500, qty: 2, pickupFrom: '21:30', pickupTo: '22:00' },
  ];

  const listeners = new Set();
  const today = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  const uid = (prefix) => prefix + Math.random().toString(36).slice(2, 9);

  function makeCode(bookings) {
    let code;
    do { code = 'Q-' + (100 + Math.floor(Math.random() * 900)); }
    while (bookings.some((b) => b.code === code));
    return code;
  }

  function newVenue(data) {
    const def = TYPE_DEFAULTS[data.type] || TYPE_DEFAULTS['Другое'];
    return { rating: null, pin: CONFIG.demoPin, emoji: def.emoji, ...data };
  }

  // Каждый новый день — свежая витрина (как в жизни: пакеты выставляются на один вечер)
  function freshDay(venues) {
    const offers = SEED_OFFERS
      .filter((o) => venues.some((v) => v.id === o.venueId))
      .map((o) => ({ id: uid('o'), ...o, createdAt: Date.now() }));
    const bookings = [];
    const add = (venueId, name, phone, count) => {
      const offer = offers.find((o) => o.venueId === venueId);
      if (!offer) return;
      for (let i = 0; i < count; i++) {
        bookings.push({ id: uid('b'), code: makeCode(bookings), offerId: offer.id, venueId,
          name, phone, fee: CONFIG.buyerFee, status: 'booked', createdAt: Date.now() - (i + 1) * 600000 });
      }
    };
    add('v1', 'Арман', '+77011112233', 2); // чтобы витрина выглядела живой
    add('v6', 'Дана', '+77024445566', 2);
    add('v3', 'Ерлан', '+77057778899', 1);
    add('v5', 'Алия', '+77471234567', 2);
    return { offers, bookings, day: today() };
  }

  function read() {
    let s = null;
    try { s = JSON.parse(localStorage.getItem(KEY)); } catch (e) { s = null; }
    if (!s || !Array.isArray(s.venues)) s = { venues: SEED_VENUES.map(newVenue) };
    // старые демо-данные без точек на карте: берём точки из образца
    s.venues.forEach((v) => {
      const seed = SEED_VENUES.find((x) => x.id === v.id);
      if (seed && v.lat == null) { v.lat = seed.lat; v.lng = seed.lng; }
    });
    if (s.day !== today()) {
      Object.assign(s, freshDay(s.venues));
      localStorage.setItem(KEY, JSON.stringify(s));
    }
    return s;
  }

  let state = read();

  function commit() {
    localStorage.setItem(KEY, JSON.stringify(state));
    listeners.forEach((fn) => fn());
  }

  // Другая вкладка (например, панель заведения) что-то поменяла — обновляемся
  window.addEventListener('storage', (e) => {
    if (e.key === KEY || e.key === MY_KEY || e.key === null) {
      state = read();
      listeners.forEach((fn) => fn());
    }
  });

  const myIds = () => { try { return JSON.parse(localStorage.getItem(MY_KEY)) || []; } catch (e) { return []; } };
  const venue = (id) => state.venues.find((v) => v.id === id);
  const offer = (id) => state.offers.find((o) => o.id === id);
  const booking = (id) => state.bookings.find((b) => b.id === id);
  const activeBookingsOf = (offerId) => state.bookings.filter((b) => b.offerId === offerId && b.status !== 'cancelled');
  // забронировано пакетов (в одной брони может быть несколько)
  const takenOf = (offerId) => activeBookingsOf(offerId).reduce((s, b) => s + (b.qty || 1), 0);
  const available = (o) => Math.max(0, o.qty - takenOf(o.id));
  const nowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
  const toMin = (hm) => { const [h, m] = String(hm || '0:0').split(':').map(Number); return h * 60 + m; };
  // Выдача по пакету уже закончилась — можно отметить «Не пришёл»
  const pickupEnded = (o) => !!o && nowMin() >= toMin(o.pickupTo);
  const noShows = () => { try { return JSON.parse(localStorage.getItem(NOSHOW_KEY)) || []; } catch (e) { return []; } };
  const saveNoShows = (list) => localStorage.setItem(NOSHOW_KEY, JSON.stringify(list));

  function normalizePhone(value) {
    let d = String(value).replace(/\D/g, '');
    if (d.length === 11 && d.startsWith('8')) d = '7' + d.slice(1);
    if (d.length === 10) d = '7' + d;
    return d.length === 11 && d.startsWith('7') ? '+' + d : null;
  }

  window.Store = {
    CONFIG, CATEGORIES, TYPES, TYPE_DEFAULTS,
    mode: 'demo',
    start: async () => {},

    subscribe: (fn) => listeners.add(fn),
    reset() {
      localStorage.removeItem(KEY);
      localStorage.removeItem(MY_KEY);
      localStorage.removeItem('qalmasyn_impact_demo');
      localStorage.removeItem(NOSHOW_KEY);
      state = read();
      commit();
    },

    // Заведения
    venues: () => state.venues,
    venue,
    addVenue(data) {
      const v = newVenue({ id: uid('v'), ...data });
      state.venues.push(v);
      commit();
      return v;
    },
    // Изменить своё заведение (сейчас — только фото)
    // patch: { photo } и/или { lat, lng } — меняются только переданные поля
    async saveVenue(id, patch) {
      const v = venue(id);
      const before = { ...v };
      if ('photo' in patch) v.photo = patch.photo || null;
      if ('lat' in patch) { v.lat = patch.lat; v.lng = patch.lng; }
      ['name', 'type', 'district', 'address', 'phone', 'emoji', 'about'].forEach((k) => { if (k in patch) v[k] = patch[k]; }); // данные заведения
      ['vtColor', 'vtSlogan', 'vtPhoto'].forEach((k) => { if (k in patch) v[k] = patch[k] || null; });   // «Моя витрина»
      try { commit(); } catch (e) { Object.assign(v, before); throw new Error('too_big'); }
    },

    // Фото: в демо хранится прямо в браузере (уменьшенное), на сервере — в хранилище Supabase
    async uploadPhoto(venueId, file) {
      const blob = await UI.compressImage(file, 640, 0.72);
      return new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(r.result);
        r.onerror = () => reject(new Error('bad_image'));
        r.readAsDataURL(blob);
      });
    },
    photoUrl: (photo) => (photo && photo.startsWith('data:') ? photo : null),

    // Пакеты
    offers: () => state.offers,
    offersOf: (venueId) => state.offers.filter((o) => o.venueId === venueId),
    offer,
    available,
    // Цена для покупателя = цена заведения + сбор
    buyerPrice: (o) => o.price + CONFIG.buyerFee,
    // Максимальная цена заведения, при которой скидка для покупателя ≥ minDiscount
    maxVenuePrice: (oldPrice) => Math.floor((oldPrice * (1 - CONFIG.minDiscount) - CONFIG.buyerFee) / 10) * 10,
    bookedCount: (o) => takenOf(o.id),
    async saveOffer(data) {
      if (data.id) {
        const existing = offer(data.id);
        if (data.qty < takenOf(data.id)) throw new Error('qty_below_booked');
        Object.assign(existing, data);
      } else {
        data = { ...data, id: uid('o'), createdAt: Date.now() };
        state.offers.push(data);
      }
      try { commit(); } catch (e) { throw new Error('too_big'); } // в демо место в браузере ограничено
      return data;
    },
    async removeOffer(id) {
      if (activeBookingsOf(id).length) throw new Error('has_bookings');
      state.offers = state.offers.filter((o) => o.id !== id);
      commit();
    },

    // Брони
    booking,
    bookingsOf: (venueId) => state.bookings.filter((b) => b.venueId === venueId),
    async book(offerId, { name, phone, qty = 1 }) {
      const o = offer(offerId);
      const since = Date.now() - CONFIG.noShowDays * 864e5;
      if (noShows().filter((x) => x.phone === phone && x.at >= since).length >= CONFIG.maxNoShows) throw new Error('blocked');
      if (!o || available(o) <= 0) throw new Error('sold_out');
      if (!(qty >= 1 && qty <= 5)) throw new Error('bad_qty');
      if (qty > available(o)) throw new Error('not_enough');
      if (state.bookings.filter((x) => x.phone === phone && x.status === 'booked').length >= CONFIG.maxBookingsPerPhone) throw new Error('limit');
      const b = { id: uid('b'), code: makeCode(state.bookings), offerId, venueId: o.venueId,
        name, phone, qty, fee: CONFIG.buyerFee * qty, status: 'booked', createdAt: Date.now() };
      state.bookings.push(b);
      localStorage.setItem(MY_KEY, JSON.stringify([...myIds(), b.id]));
      commit();
      return b;
    },
    async cancel(id) {
      const b = booking(id);
      if (b && b.status === 'booked') { b.status = 'cancelled'; commit(); }
    },
    async pickUp(id) {
      const b = booking(id);
      if (!b || (b.status !== 'booked' && b.status !== 'no_show')) return;
      if (b.status === 'no_show') saveNoShows(noShows().filter((x) => x.id !== b.id)); // пришёл позже — неявку снимаем
      b.status = 'picked'; b.pickedAt = Date.now(); commit();
    },
    pickupEnded,
    async markNoShow(id) {
      const b = booking(id);
      if (!b || b.status !== 'booked') throw new Error('not_allowed');
      if (!pickupEnded(offer(b.offerId))) throw new Error('too_early');
      b.status = 'no_show';
      saveNoShows([...noShows(), { id: b.id, phone: b.phone, at: Date.now() }]);
      commit();
    },
    // Отчёт за месяц ('2026-12'). В демо: сегодняшние брони + пример прошлых дней
    // (одинаковый при каждом открытии, чтобы было видно, как выглядит отчёт)
    async report(venueId, month) {
      const t = today();
      const [y, m] = month.split('-').map(Number);
      if (month > t.slice(0, 7)) return [];
      const base = SEED_OFFERS.find((o) => o.venueId === venueId) || { category: 'bakery', price: 1200, oldPrice: 3500 };
      let h = 7;
      for (const ch of venueId + month) h = (h * 31 + ch.charCodeAt(0)) % 2147483647;
      const rnd = () => { h = (h * 48271) % 2147483647; return h / 2147483647; };
      const lastDay = month === t.slice(0, 7) ? Number(t.slice(8)) - 1 : new Date(y, m, 0).getDate();
      const rows = [];
      for (let d = 1; d <= lastDay; d++) {
        const day = `${month}-${String(d).padStart(2, '0')}`;
        for (let i = Math.floor(rnd() * 4); i > 0; i--) {
          const r = rnd();
          const status = r < 0.82 ? 'picked' : r < 0.92 ? 'no_show' : 'cancelled';
          const at = new Date(y, m - 1, d, 20, 30 + Math.floor(rnd() * 30)).getTime();
          const q = rnd() < 0.15 ? 2 : 1;
          rows.push({ day, code: 'Q-' + (100 + Math.floor(rnd() * 900)), status, category: base.category, qty: q,
            price: base.price * q, oldPrice: base.oldPrice * q, createdAt: at - 3600000, pickedAt: status === 'picked' ? at : null });
        }
      }
      if (month === t.slice(0, 7)) {
        state.bookings.filter((b) => b.venueId === venueId).forEach((b) => {
          const o = offer(b.offerId);
          const q = b.qty || 1;
          rows.push({ day: t, code: b.code, status: b.status, category: o ? o.category : 'mixed', qty: q,
            price: o ? o.price * q : 0, oldPrice: o ? o.oldPrice * q : 0, createdAt: b.createdAt, pickedAt: b.pickedAt || null });
        });
      }
      return rows;
    },
    // Найти бронь по коду: подходит «Q-482», «q482» или просто «482»
    findByCode(venueId, input) {
      const digits = String(input).replace(/\D/g, '');
      if (digits.length < 3 || digits.length > 4) return null;
      return state.bookings.find((b) => b.venueId === venueId && b.code === 'Q-' + digits) || null;
    },
    myBookings: () => myIds().map(booking).filter(Boolean).reverse(),

    // Имя и телефон покупателя, чтобы не вводить заново
    profile() { try { return JSON.parse(localStorage.getItem(PROFILE_KEY)) || {}; } catch (e) { return {}; } },
    saveProfile: (p) => localStorage.setItem(PROFILE_KEY, JSON.stringify(p)),

    normalizePhone,

    // ===== Вход заведения (демо: выбор заведения + PIN) =====
    session() {
      const id = localStorage.getItem(SESSION_KEY);
      return id && venue(id) ? { venueId: id, active: true } : null;
    },
    async login({ venueId, pin }) {
      const v = venue(venueId);
      if (!v || pin !== v.pin) throw new Error('bad_login');
      localStorage.setItem(SESSION_KEY, v.id);
    },
    async register(data) {
      const v = Store.addVenue({ name: data.name, type: data.type, district: data.district, address: data.address, phone: data.phone });
      localStorage.setItem(SESSION_KEY, v.id);
      return { venueId: v.id };
    },
    async logout() { localStorage.removeItem(SESSION_KEY); },
  };

  // ===== Общие мелочи для экранов =====
  const moneyFmt = new Intl.NumberFormat('ru-RU');
  let toastTimer;

  // Линейные иконки (24×24, цвет берётся из CSS color)
  const ICONS = {
    all: '<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/>',
    bakery: '<path d="M4 11c0-3 3.6-5 8-5s8 2 8 5c0 1-.6 1.6-1.5 1.8V18a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1v-5.2C4.6 12.6 4 12 4 11z"/><path d="M9 9l1 2M12 8.5V11M15 9l-1 2"/>',
    meals: '<path d="M3 11h18a9 8 0 0 1-18 0z"/><path d="M8 7.5c0-1.5 1-1.5 1-3M12 7.5c0-1.5 1-1.5 1-3M16 7.5c0-1.5 1-1.5 1-3"/>',
    sweets: '<path d="M4 20v-7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v7z"/><path d="M4 15c1.5 1 3 1 4 0s2.5-1 4 0 2.5 1 4 0 2.5-1 4 0"/><path d="M12 11V7.5"/><path d="M12 4c.9.9.9 1.9 0 2.8-.9-.9-.9-1.9 0-2.8z"/>',
    mixed: '<path d="M5 8h14l-1 12H6z"/><path d="M9 8a3 3 0 0 1 6 0"/>',
    tenge: '<circle cx="12" cy="12" r="9"/><path d="M8.5 8h7M8.5 11h7M12 11v6"/>',
    coffee: '<path d="M5 9h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5z"/><path d="M16 11h1.5a2.5 2.5 0 0 1 0 5H16"/><path d="M8.5 3.5c0 1.4 1 1.4 1 2.8M12.5 3.5c0 1.4 1 1.4 1 2.8"/>',
    store: '<path d="M4 10l1.5-5h13L20 10"/><path d="M4 10a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0 2.7 2.7 0 0 0 5.3 0"/><path d="M5 12v7h14v-7"/><path d="M10 19v-4h4v4"/>',
    search: '<circle cx="11" cy="11" r="6"/><path d="M20 20l-4.5-4.5"/>',
    clock: '<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>',
    pin: '<path d="M12 21s-6-5.3-6-10a6 6 0 0 1 12 0c0 4.7-6 10-6 10z"/><circle cx="12" cy="11" r="2"/>',
    tag: '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.5"/>',
    fire: '<path d="M12 21c-4 0-6-2.7-6-6 0-4 4-6 4-10 3 2 4 4 4 6 1-1 1.5-2 1.5-3 2 1.5 2.5 4 2.5 7 0 3.3-2 6-6 6z"/>',
    star: '<path d="M12 4l2.4 5 5.4.6-4 3.7 1.1 5.3L12 16l-4.9 2.6 1.1-5.3-4-3.7 5.4-.6z"/>',
    bag: '<path d="M5 8h14l-1 12H6z"/><path d="M9 8a3 3 0 0 1 6 0"/>',
    ticket: '<path d="M4 7h16v3a2 2 0 0 0 0 4v3H4v-3a2 2 0 0 0 0-4z"/><path d="M14 7v10" stroke-dasharray="2 2"/>',
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    map: '<path d="M9 5l-5 2v12l5-2 6 2 5-2V5l-5 2z"/><path d="M9 5v12M15 7v12"/>',
    help: '<circle cx="12" cy="12" r="8.5"/><path d="M9.7 9.6a2.4 2.4 0 0 1 4.7.7c0 1.7-2.4 2-2.4 3.6"/><path d="M12 16.8h.01"/>',
    bell: '<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
    heart: '<path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20z"/>',
    leaf: '<path d="M5 19c0-8 5-13 14-14 0 9-5 14-13 14z"/><path d="M5 19c3-4 6-7 10-9"/>',
    locate: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3"/><circle cx="12" cy="12" r="7"/>',
  };

  window.UI = {
    typeLabel,
    icon: (name, cls = '') => `<svg class="ico ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`,
    $: (sel, root = document) => root.querySelector(sel),
    $$: (sel, root = document) => [...root.querySelectorAll(sel)],
    fmt: (n) => moneyFmt.format(Math.round(n)) + ' ₸',
    esc: (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])),
    time: (ts) => new Date(ts).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }),
    // Скидка, которую видит покупатель (с учётом сбора)
    discount: (o) => Math.round((1 - (o.price + CONFIG.buyerFee) / o.oldPrice) * 100),
    plural(n, [one, few, many]) {
      const m10 = n % 10, m100 = n % 100;
      if (m10 === 1 && m100 !== 11) return one;
      if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
      return many;
    },
    // Сжать фото на телефоне перед отправкой: длинная сторона до max px, JPEG.
    // Фото 5 МБ с камеры превращается примерно в 150–250 КБ.
    compressImage(file, max = 1280, quality = 0.8) {
      return new Promise((resolve, reject) => {
        if (!file || (file.type && !/^image\//.test(file.type))) return reject(new Error('bad_image'));
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
          const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(img.naturalWidth * k);
          canvas.height = Math.round(img.naturalHeight * k);
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#fff'; // прозрачный PNG → белый фон
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          URL.revokeObjectURL(url);
          canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('bad_image'))), 'image/jpeg', quality);
        };
        img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('bad_image')); };
        img.src = url;
      });
    },
    // Фото пакета, иначе фото заведения, иначе ничего (тогда показываем эмодзи)
    photoOf: (o, v) => Store.photoUrl((o && o.photo) || (v && v.photo)),

    toast(text) {
      let el = document.querySelector('.toast');
      if (!el) { el = document.createElement('div'); el.className = 'toast'; el.setAttribute('role', 'status'); document.body.append(el); }
      el.textContent = text;
      el.classList.toggle('is-long', text.length > 60);   // длинная подсказка: в несколько строк и дольше
      el.classList.add('is-on');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => el.classList.remove('is-on'), Math.max(2600, text.length * 55));
    },
  };

  // Кнопка «Сбросить демо» в верхней полосе
  document.addEventListener('click', (e) => {
    if (!e.target.closest('[data-reset]')) return;
    if (confirm(L('Вернуть демо-данные к началу? Все брони и добавленные пакеты удалятся.', 'Демо-деректерді бастапқы күйге қайтару керек пе? Барлық бронь мен қосылған пакеттер өшеді.'))) {
      Store.reset();
      UI.toast(L('Демо сброшено', 'Демо бастапқы күйге қайтарылды'));
    }
  });
})();
