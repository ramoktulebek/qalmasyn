// Экран покупателя: витрина пакетов, бронь, мои брони
(function () {
  const { $, $$, fmt, esc, discount, plural, toast, icon, photoOf, typeLabel } = UI;
  // Переводчик из lang.js берём сразу: Leaflet (карта) тоже называет себя window.L и может его затереть
  const L = window.L;

  // Логотип заведения: фото, если есть, иначе эмодзи
  const logo = (v) => {
    const url = Store.photoUrl(v.photo);
    return url ? `<img src="${esc(url)}" alt="" loading="lazy">` : esc(v.emoji);
  };
  const { CATEGORIES } = Store;

  // ===== Объёмный крафт-пакет: точки на карте, пустые экраны, загрузка, дерево «Вклада» =====
  // Градиенты и сам пакет лежат один раз в начале страницы, рисунки ссылаются на них через <use>.
  document.body.insertAdjacentHTML('afterbegin', `
    <svg class="bbm-defs" width="0" height="0" aria-hidden="true" focusable="false" style="position:absolute;width:0;height:0;overflow:hidden">
      <defs>
        <linearGradient id="bbm-front" x1="0" x2="1"><stop offset="0" stop-color="#fbdcb0"/><stop offset=".55" stop-color="#f1c48c"/><stop offset="1" stop-color="#dba567"/></linearGradient>
        <linearGradient id="bbm-side" x1="0" x2="1"><stop offset="0" stop-color="#c88f50"/><stop offset="1" stop-color="#a87138"/></linearGradient>
        <linearGradient id="bbm-fold" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#f3c88e"/><stop offset="1" stop-color="#d29a59"/></linearGradient>
        <radialGradient id="bbm-leaf" cx="35%" cy="30%" r="80%"><stop offset="0" stop-color="#a6e095"/><stop offset=".6" stop-color="#4c9a52"/><stop offset="1" stop-color="#2c6534"/></radialGradient>
        <radialGradient id="bbm-crown" cx="35%" cy="28%" r="80%"><stop offset="0" stop-color="#8fd27f"/><stop offset=".55" stop-color="#4f9c4f"/><stop offset="1" stop-color="#2d6a33"/></radialGradient>
        <radialGradient id="bbm-crown-back" cx="40%" cy="30%" r="80%"><stop offset="0" stop-color="#5fae5c"/><stop offset="1" stop-color="#245a2b"/></radialGradient>
        <linearGradient id="bbm-trunk" x1="0" x2="1"><stop offset="0" stop-color="#a87444"/><stop offset=".5" stop-color="#8a5a32"/><stop offset="1" stop-color="#5e3a1c"/></linearGradient>
        <radialGradient id="bbm-tom" cx="35%" cy="30%" r="75%"><stop offset="0" stop-color="#ffa184"/><stop offset=".5" stop-color="#e65c3a"/><stop offset="1" stop-color="#a5301a"/></radialGradient>
        <radialGradient id="bbm-sun" cx="40%" cy="35%" r="70%"><stop offset="0" stop-color="#ff9a7a"/><stop offset=".7" stop-color="#e65c3a"/><stop offset="1" stop-color="#c8462a"/></radialGradient>
        <symbol id="bbm-bag" viewBox="0 0 76 77">
          <path d="M56 18l9-4 4 56-9 6z" fill="url(#bbm-side)" stroke="#7c4e20" stroke-opacity=".35" stroke-linejoin="round"/>
          <path d="M9 18h47l4 58H5z" fill="url(#bbm-front)" stroke="#a06a30" stroke-opacity=".35" stroke-linejoin="round"/>
          <path d="M15 18l.6 40-8 13" fill="none" stroke="#b47a3b" stroke-width="1.6" stroke-linecap="round" opacity=".35"/>
          <path d="M7 10h51v8H7a4 4 0 0 1 0-8z" fill="url(#bbm-fold)" stroke="#a06a30" stroke-opacity=".35"/>
          <path d="M58 10l9-4v8l-9 4z" fill="#b97e40"/>
          <path d="M10 12.5h40" stroke="#fff" stroke-width="1.3" stroke-linecap="round" opacity=".55"/>
        </symbol>
      </defs>
    </svg>`);

  // Пакет с настроением для пустых экранов: sleep — спит (пакетов нет), search — ищет (ничего не нашлось),
  // heart — избранное, ticket — брони, error — нет связи, load — прыгает, пока грузится
  const FACE = '#6b4420';
  const MOODS = {
    sleep: `<path d="M42 58q4 3 8 0M58 58q4 3 8 0" stroke="${FACE}" stroke-width="2.2" fill="none" stroke-linecap="round"/>
      <ellipse cx="54" cy="67" rx="2" ry="2.4" fill="${FACE}" opacity=".7"/>
      <path d="M101 9a9 9 0 1 0 7 15 7 7 0 1 1-7-15z" fill="#f5c451"/>
      <text class="bbm-z bbm-z--1" x="84" y="40" font-size="13" font-weight="800" fill="#7f9c86">z</text>
      <text class="bbm-z bbm-z--2" x="92" y="32" font-size="10" font-weight="800" fill="#7f9c86">z</text>`,
    search: `<circle cx="48" cy="58" r="2.6" fill="${FACE}"/><circle cx="62" cy="58" r="2.6" fill="${FACE}"/>
      <path d="M50 67h8" stroke="${FACE}" stroke-width="2" stroke-linecap="round"/>
      <g class="bbm-glass"><circle cx="93" cy="60" r="10" fill="rgba(255,255,255,.55)" stroke="#1b3b2b" stroke-width="3.2"/>
        <path d="M100 68l8 9" stroke="#1b3b2b" stroke-width="4.5" stroke-linecap="round"/>
        <path d="M88 55q3-3 7-2" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round"/></g>`,
    heart: `<path d="M43 60l3-3.4 3 3.4M59 60l3-3.4 3 3.4" stroke="${FACE}" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M49 65q5 4.5 10 0" stroke="${FACE}" stroke-width="2.2" fill="none" stroke-linecap="round"/>
      <path class="bbm-heart" d="M92 30c-4-6-14-3-12 5 1 5 12 11 12 11s11-6 12-11c2-8-8-11-12-5z" fill="#e65c3a"/>`,
    ticket: `<circle cx="48" cy="58" r="2.6" fill="${FACE}"/><circle cx="62" cy="58" r="2.6" fill="${FACE}"/>
      <path d="M49 65q5 4 10 0" stroke="${FACE}" stroke-width="2.2" fill="none" stroke-linecap="round"/>
      <g class="bbm-ticket"><path d="M82 46h24v8a4 4 0 0 0 0 8v8H82v-8a4 4 0 0 0 0-8z" fill="#fff" stroke="#e65c3a" stroke-width="2.2" stroke-linejoin="round"/>
        <path d="M88 54h12M88 60h8" stroke="#e65c3a" stroke-width="2" stroke-linecap="round"/></g>`,
    error: `<path d="M44 56l5 2M64 56l-5 2" stroke="${FACE}" stroke-width="2.2" stroke-linecap="round"/>
      <circle cx="48" cy="60" r="2.2" fill="${FACE}"/><circle cx="60" cy="60" r="2.2" fill="${FACE}"/>
      <path d="M48 68q3-3 6 0t6 0" stroke="${FACE}" stroke-width="2" fill="none" stroke-linecap="round"/>
      <path d="M86 32a8 8 0 0 1 15-3 6 6 0 0 1 2 12H88a5 5 0 0 1-2-9z" fill="#dfe7e1"/>
      <path d="M87 26l18 18" stroke="#e65c3a" stroke-width="2.6" stroke-linecap="round"/>`,
    load: `<circle cx="48" cy="58" r="2.6" fill="${FACE}"/><circle cx="62" cy="58" r="2.6" fill="${FACE}"/>
      <path d="M49 65q5 4 10 0" stroke="${FACE}" stroke-width="2.2" fill="none" stroke-linecap="round"/>`,
  };
  const bagMood = (mood) => `
    <svg class="bbm bbm--${mood}" viewBox="0 0 120 106" aria-hidden="true">
      <ellipse class="bbm-shadow" cx="60" cy="99" rx="26" ry="4.5" fill="#1b3b2b" opacity=".13"/>
      <g class="bbm-body"><use href="#bbm-bag" x="22" y="20" width="76" height="77"/>${MOODS[mood] || ''}</g>
    </svg>`;
  const emptyHTML = (mood, html) => `<div class="empty empty--art">${bagMood(mood)}<p>${html}</p></div>`;

  // Шапка вкладки «Заведения»: заголовок и число заведений в одну строку, под ними — короткое ровное описание
  (() => {
    const view = $('[data-view="venues"]');
    const h = view && view.querySelector('.apptitle');
    const sub = view && view.querySelector('.appsub');
    const cnt = $('#venues-count');
    if (!h || !sub || !cnt) return;
    const head = document.createElement('div');
    head.className = 'vhead';
    const row = document.createElement('div');
    row.className = 'vhead__row';
    h.replaceWith(head);
    row.append(h, cnt);
    cnt.className = 'vhead__n';
    sub.className = 'vhead__sub';
    sub.innerHTML = L('Пекарни, кофейни и кафе Актау — вечером отдают остатки дня со скидкой',
      'Ақтаудың наубайханалары, кофеханалары мен кафелері — кешке күннің қалған тағамын жеңілдікпен береді');
    head.append(row, sub);
  })();

  // Статичные иконки в разметке: <span data-icon="search">
  $$('[data-icon]').forEach((el) => { el.outerHTML = icon(el.dataset.icon); });

  const state = { category: 'all', search: '', pills: new Set() };

  // Сколько колонок у сетки пакетов и заведений на компьютере (как в app.css): 4 на широком экране, иначе 3
  const WIDE = window.matchMedia('(min-width: 1400px)');
  const cols = () => (WIDE.matches ? 4 : 3);
  const fillGap = (n, c = cols()) => (state.search || !(n % c) ? 0 : c - (n % c));
  WIDE.addEventListener('change', () => renderList());
  // Заведения на узком компьютере (960–1199) — в 2 колонки (buyer.css), иначе названия обрезаются
  const NARROW = window.matchMedia('(min-width: 960px) and (max-width: 1199px)');
  const vcols = () => (NARROW.matches ? 2 : cols());
  NARROW.addEventListener('change', () => renderPartners());

  // ===== Поиск: «арабика» находит «Arabica», «кофейня» — все кофейни =====
  // Кириллицу (вместе с казахскими буквами) переводим в латиницу и упрощаем похожие звуки
  const TRANSLIT = {
    а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'i', к: 'k',
    л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts',
    ч: 'ch', ш: 'sh', щ: 'sh', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya',
    ә: 'a', ғ: 'g', қ: 'k', ң: 'n', ө: 'o', ұ: 'u', ү: 'u', һ: 'h', і: 'i',
  };
  const norm = (s) => String(s || '').toLowerCase()
    .replace(/[а-яёәғқңөұүһі]/g, (ch) => TRANSLIT[ch] ?? ch)
    .replace(/ck|c|q/g, 'k').replace(/x/g, 'ks').replace(/w/g, 'v').replace(/ph/g, 'f').replace(/kh/g, 'h')
    .replace(/[^a-z0-9]+/g, ' ').trim();
  const venueText = (v) => norm(`${v.name} ${v.type || ''} ${v.type ? typeLabel(v.type) : ''} ${v.district || ''} ${v.address || ''}`);
  const findIn = (text) => !state.search || text.includes(state.search);
  const offerText = (o) => `${norm(o.title)} ${norm(o.description)} ${norm(CATEGORIES[o.category]?.label)}`;
  // Название пакета от заведения, иначе — тип («Выпечка»)
  const offerName = (o) => (o.title ? esc(o.title) : CATEGORIES[o.category].label);
  // Заведение находится по названию, типу, адресу — или по своим пакетам («десерт» → кондитерская)
  const venueFound = (v) => findIn(venueText(v)) || Store.offersOf(v.id).some((o) => findIn(offerText(o)));
  const sheet = $('#sheet');
  const sheetBody = $('#sheet-body');
  let lastStatuses = statusMap();

  // ===== Категории и быстрые фильтры =====
  // Категории витрины — по типу заведения (типы те же, что в анкете заведения: Store.TYPES).
  // «Другое» видно только во «Все».
  const VCATS = {
    // ­ — мягкий перенос: длинное казахское слово переносится «Наубай-ханалар», а не налезает на соседей
    bakery: { label: L('Пекарни', 'Наубай­ханалар'), icon: 'bakery', types: ['Пекарня'], of: L('пекарни', 'наубайханалар') },
    coffee: { label: L('Кофейни', 'Кофе­ханалар'), icon: 'coffee', types: ['Кофейня'], of: L('кофейни', 'кофеханалар') },
    meals: { label: L('Готовая еда', 'Дайын тағам'), icon: 'meals', types: ['Кафе / столовая', 'Кулинария'], of: L('кафе и кулинарии', 'кафелер мен аспаздық дүкендер') },
    sweets: { label: L('Десерты', 'Десерттер'), icon: 'sweets', types: ['Кондитерская'], of: L('кондитерские', 'кондитерлік дүкендер') },
  };
  const CHEAP = 2000;   // фильтр «До 2 000 ₸» — цена для покупателя
  const inCat = (v, key) => key === 'all' || Boolean(v && VCATS[key]?.types.includes(v.type));
  const CAT_LIST = [['all', L('Все', 'Барлығы'), 'all'], ...Object.entries(VCATS).map(([k, c]) => [k, c.label, c.icon])];
  const PILLS = [
    ['discount', 'tag', L('Скидка 60%+', 'Жеңілдік 60%+')],
    ['cheap', 'tenge', L('До 2 000 ₸', '2 000 ₸ дейін')],
    ['soon', 'clock', L('Скоро выдача', 'Беру жақында')],
    ['last', 'fire', L('Последние', 'Соңғылары')],
    ['near', 'locate', L('Рядом', 'Жақын маңда')],
    ['fav', 'heart', L('Избранное', 'Таңдаулылар')],
  ];

  // ===== Время выдачи: «сейчас», «через 40 мин», «закончилась» =====
  // Считаем по часам Актау, даже если телефон в другом часовом поясе.
  const AKTAU_CLOCK = (() => {
    try { return new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Aqtau', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }); } catch (e) { return null; }
  })();
  const toMin = (hhmm) => { const [h, m] = String(hhmm || '0:0').split(':').map(Number); return h * 60 + (m || 0); };
  function nowMin() {
    const d = new Date();
    let t = AKTAU_CLOCK ? toMin(AKTAU_CLOCK.format(d)) : d.getHours() * 60 + d.getMinutes();
    // Демо всегда показывает идущий вечер: после 19:00 его часы стоят на 19:40
    if (Store.mode === 'demo' && t >= 19 * 60) t = 19 * 60 + 40;
    return t;
  }
  function slotOf(o, now = nowMin()) {
    const from = toMin(o.pickupFrom);
    const to = toMin(o.pickupTo);
    if (now >= to) return { kind: 'ended' };
    if (now >= from) return { kind: 'now', left: to - now };
    return { kind: 'soon', wait: from - now, hour: Math.floor(from / 60) };
  }
  // Маршрут в 2ГИС: «откуда» пусто — 2ГИС сам возьмёт место, где сейчас человек.
  // На телефоне с установленным 2ГИС ссылка откроется сразу в приложении.
  const routeUrl = (p) => `https://2gis.kz/aktau/directions/points/%7C${p.lng}%2C${p.lat}`;
  const dur = (m) => (m < 60 ? `${m} мин` : `${Math.floor(m / 60)} ${L('ч', 'сағ')}${m % 60 ? ` ${m % 60} мин` : ''}`);
  function whenChip(o, s) {
    if (s.kind === 'now') return `<span class="ocard__when is-now"><i></i>${L(`Сейчас · до ${o.pickupTo}`, `Қазір · ${o.pickupTo} дейін`)}</span>`;
    if (s.kind === 'ended') return `<span class="ocard__when is-ended">${L('Выдача закончилась', 'Беру аяқталды')}</span>`;
    return `<span class="ocard__when">${icon('clock')}${s.wait <= 180 ? L(`через ${dur(s.wait)}`, `${dur(s.wait)} кейін`) : L(`с ${o.pickupFrom}`, `${o.pickupFrom} бастап`)}</span>`;
  }
  const hh = (h) => `${String(h % 24).padStart(2, '0')}:00`;

  // Пакет без фото: фирменный крафт-пакет с наклейкой категории вместо эмодзи
  const bagArt = (o) => `
    <span class="bagart" aria-hidden="true">
      <svg viewBox="0 0 120 120">
        <ellipse cx="60" cy="109" rx="36" ry="5" fill="#1b3b2b" opacity=".13"/>
        <path d="M31 35h58l5 70H26z" fill="#f4cf9e" stroke="#1b3b2b" stroke-width="3" stroke-linejoin="round"/>
        <path d="M38 35l1 52-12 16" fill="none" stroke="#1b3b2b" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" opacity=".35"/>
        <path d="M29 22h61a6.5 6.5 0 0 1 0 13H29z" fill="#e9b97f" stroke="#1b3b2b" stroke-width="3" stroke-linejoin="round"/>
        <path d="M82 92c-.5-8 4.5-13.5 12.5-13.7.5 8-4.5 13.5-12.5 13.7z" fill="#4c9a52"/>
      </svg>
      <span class="bagart__sticker">${icon(o.category in CATEGORIES ? o.category : 'bag')}</span>
    </span>`;

  // ===== Избранные заведения (хранятся на этом телефоне) =====
  const FAV_KEY = `bereke_favs_${Store.mode}`;
  const favs = new Set((() => { try { return JSON.parse(localStorage.getItem(FAV_KEY)) || []; } catch (e) { return []; } })());
  const isFav = (id) => favs.has(String(id));
  const favHTML = (v) => `<span class="fav${isFav(v.id) ? ' is-on' : ''}" role="button" tabindex="0" data-fav="${esc(v.id)}"
    aria-pressed="${isFav(v.id)}" aria-label="${isFav(v.id) ? L('Убрать из избранного', 'Таңдаулылардан алып тастау') : L('В избранное', 'Таңдаулыларға қосу')}: ${esc(v.name)}">${icon('heart')}</span>`;

  function toggleFav(id) {
    id = String(id);
    const on = !favs.has(id);
    on ? favs.add(id) : favs.delete(id);
    try { localStorage.setItem(FAV_KEY, JSON.stringify([...favs])); } catch (e) { /* нет места — не страшно */ }
    toast(on ? L('Добавили в избранное ♥', 'Таңдаулыларға қосылды ♥') : L('Убрали из избранного', 'Таңдаулылардан алынды'));
    renderList();
    renderMapCard();
  }
  // Сердце лежит внутри карточки: перехватываем нажатие раньше, чтобы не открылась сама карточка
  function favPress(e) {
    const el = e.target.closest?.('[data-fav]');
    if (!el) return;
    if (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    e.stopPropagation();
    toggleFav(el.dataset.fav);
  }
  document.addEventListener('click', favPress, true);
  document.addEventListener('keydown', favPress, true);

  // ===== Telegram: «Сообщить, когда выложат» =====
  // Имя бота приходит с сервера (app_settings). В демо кнопка есть, но только показывает подсказку.
  const tgOn = () => Store.mode === 'demo' || Boolean(Store.CONFIG.telegramBot);
  // Кнопки «сообщать о новых пакетах»: сначала push на телефон (если сервер и браузер умеют), потом Telegram
  function tgHTML(v, opts = {}) { return pushHTML(v, opts) + tgOnlyHTML(v, opts); }

  // ===== Push на телефон: «Уведомления о новых пакетах» =====
  // Ключ приходит с сервера (app_settings.push_key). Подписка и проверки — в pwa.js (window.BBPush, подключён в <head> без defer).
  const pushOn = () => Boolean(window.BBPush) && (Store.mode === 'demo' || Boolean(Store.CONFIG.pushKey))
    && (window.BBPush.supported() || window.BBPush.needsInstall());
  function pushHTML(v, { wide = false } = {}) {
    if (!pushOn()) return '';
    const key = v ? v.id : 'all';
    const mine = window.BBPush.has(key);
    const viaAll = !mine && v && window.BBPush.has('all');
    const title = mine || viaAll
      ? L('Уведомления включены', 'Хабарландыру қосулы')
      : v ? L(`Уведомления о пакетах «${esc(v.name)}»`, `«${esc(v.name)}» пакеттері туралы хабарландыру`)
        : L('Уведомления о новых пакетах', 'Жаңа пакеттер туралы хабарландыру');
    const sub = viaAll ? L('Приходят от всех заведений · нажмите, чтобы отключить', 'Барлық мекемеден келеді · өшіру үшін басыңыз')
      : mine ? L('Нажмите, чтобы отключить', 'Өшіру үшін басыңыз')
      : v ? L('Придёт на телефон, когда заведение выложит пакеты', 'Мекеме пакет салғанда телефонға келеді')
        : L('На телефон — не чаще раза в день от каждого заведения', 'Телефонға — әр мекемеден күніне бір реттен жиі емес');
    return `<button type="button" class="tgbtn tgbtn--push${wide ? ' tgbtn--wide' : ''}${mine || viaAll ? ' is-on' : ''}"
      data-push="${esc(viaAll ? 'all' : key)}" data-push-on="${mine || viaAll ? '1' : ''}" data-wide="${wide ? '1' : ''}" data-venue="${v ? esc(v.id) : ''}">
      <span class="tgbtn__ico">${icon('bell')}</span>
      <span class="tgbtn__text"><b>${title}</b><small>${sub}</small></span>
    </button>`;
  }
  const PUSH_ERR = {
    denied: () => L('Уведомления запрещены в настройках браузера. Разрешите их для berekebox.kz и попробуйте снова.',
      'Браузер баптауында хабарландыруға тыйым салынған. berekebox.kz үшін рұқсат беріп, қайталап көріңіз.'),
    ios_install: () => L('На iPhone уведомления работают из приложения: «Поделиться» → «На экран „Домой“», затем откройте Bereke Box с экрана.',
      'iPhone-да хабарландыру қосымшадан жұмыс істейді: «Бөлісу» → «Басты экранға», содан кейін Bereke Box-ты экраннан ашыңыз.'),
    unsupported: () => L('Этот браузер не умеет уведомления. Откройте berekebox.kz в Chrome или Safari.',
      'Бұл браузер хабарландыруды қолдамайды. berekebox.kz-ті Chrome немесе Safari-де ашыңыз.'),
  };
  function refreshPush() {
    $$('[data-push]:not([data-inline])').forEach((btn) => {
      const v = btn.dataset.venue ? Store.venue(btn.dataset.venue) : null;
      btn.outerHTML = pushHTML(v, { wide: btn.dataset.wide === '1' });
    });
    if ($('[data-push][data-inline]') || pushOn()) renderList();     // строка «Сегодня» под заголовком
  }
  document.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-push]');
    if (!btn || btn.disabled) return;
    e.preventDefault();
    if (Store.mode === 'demo') {
      toast(L('В демо уведомления не подключены — в рабочей версии придут на телефон', 'Демода хабарландыру қосылмаған — жұмыс нұсқасында телефонға келеді'));
      return;
    }
    const key = btn.dataset.push;
    const on = btn.dataset.pushOn === '1';
    btn.disabled = true;
    try {
      if (on) {
        await window.BBPush.disable(key);
        toast(L('Уведомления отключены', 'Хабарландыру өшірілді'));
      } else {
        await window.BBPush.enable(key);
        toast(L('Готово! Сейчас придёт проверочное уведомление', 'Дайын! Қазір тексеру хабарландыруы келеді'));
      }
    } catch (err) {
      const msg = PUSH_ERR[err && err.code];
      toast(msg ? msg() : L('Не получилось. Проверьте интернет и попробуйте ещё раз.', 'Болмады. Интернетті тексеріп, қайталап көріңіз.'));
    }
    refreshPush();
  });
  if (window.BBPush) {
    const before = window.BBPush.list().join();
    window.BBPush.sync().then((list) => { if (list.join() !== before && Store.venues().length) refreshPush(); }).catch(() => {});
  }

  function tgOnlyHTML(v, { wide = false } = {}) {
    if (!tgOn()) return '';
    const bot = Store.CONFIG.telegramBot;
    const href = bot ? `https://t.me/${encodeURIComponent(bot)}?start=${v ? `v_${v.id}` : 'all'}` : '';
    const text = v
      ? L(`Сообщать о новых пакетах «${esc(v.name)}»`, `«${esc(v.name)}» жаңа пакеттері туралы хабарлау`)
      : L('Сообщать о новых пакетах всех заведений', 'Барлық мекеменің жаңа пакеттері туралы хабарлау');
    return `<a class="tgbtn${wide ? ' tgbtn--wide' : ''}" ${href ? `href="${esc(href)}" target="_blank" rel="noopener"` : 'href="#" data-tg-demo'}>
      <span class="tgbtn__ico">${icon('bell')}</span>
      <span class="tgbtn__text"><b>${text}</b><small>${v
        ? L('Бот напишет в Telegram, когда заведение выложит пакеты', 'Мекеме пакет салғанда бот Telegram-ға жазады')
        : L('Бот напишет в Telegram — не чаще раза в день от каждого', 'Бот Telegram-ға жазады — әр мекемеден күніне бір реттен жиі емес')}</small></span>
    </a>`;
  }
  document.addEventListener('click', (e) => {
    if (!e.target.closest('[data-tg-demo]')) return;
    e.preventDefault();
    toast(L('В демо Telegram не подключён — в рабочей версии откроется бот Bereke Box', 'Демода Telegram қосылмаған — жұмыс нұсқасында Bereke Box боты ашылады'));
  });

  // ===== «Рядом»: расстояние до заведения =====
  let here = null;
  function distKm(v) {
    const p = here && v && Maps.pointOf(v);
    if (!p) return null;
    const r = Math.PI / 180;
    const a = Math.sin(((p.lat - here.lat) * r) / 2) ** 2
      + Math.cos(here.lat * r) * Math.cos(p.lat * r) * Math.sin(((p.lng - here.lng) * r) / 2) ** 2;
    return { km: 12742 * Math.asin(Math.sqrt(a)), approx: p.approx };
  }
  const distLabel = (v) => {
    const d = distKm(v);
    if (!d) return '';
    const s = d.km < 1 ? `${Math.max(100, Math.round(d.km * 10) * 100)} м`
      : `${new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 }).format(d.km)} км`;
    return (d.approx ? '≈' : '') + s;
  };
  const byDistance = (a, b) => (distKm(a)?.km ?? 1e9) - (distKm(b)?.km ?? 1e9);
  // «Рядом» — только заведения в этом радиусе (Актау небольшой: 3 км — пешком или пара минут на такси)
  const NEAR_KM = 3;
  const isNear = (v) => { const d = distKm(v); return Boolean(d) && d.km <= NEAR_KM; };

  function locate() {
    if (!navigator.geolocation) { toast(L('Телефон не даёт определить место', 'Телефон орныңды анықтауға мүмкіндік бермейді')); setPill('near', false); return; }
    toast(L('Ищем, где ты…', 'Қай жердесің, іздеп жатырмыз…'));
    navigator.geolocation.getCurrentPosition((pos) => {
      here = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      renderList();
    }, () => {
      toast(L('Не получилось определить место. Разреши доступ к геолокации', 'Орныңды анықтау мүмкін болмады. Геолокацияға рұқсат бер'));
      setPill('near', false);
    }, { enableHighAccuracy: true, timeout: 10000, maximumAge: 300000 });
  }

  $('#cats').innerHTML = CAT_LIST.map(([key, label, ic]) => `
    <button class="cat${key === 'all' ? ' is-active' : ''}" data-cat="${key}">
      <span class="cat__icon cat__icon--${key}"><img src="img/cats/${key}.svg?v=4" alt="" width="64" height="64"></span>
      <span class="cat__text"><span class="cat__label">${label}</span><span class="cat__count" data-count="${key}"></span></span>
    </button>`).join('');

  $('#pills').innerHTML = PILLS.map(([key, ic, label]) =>
    `<button class="chip" data-pill="${key}" aria-pressed="false">${icon(ic)}${label}</button>`).join('');

  // Одна категория на витрине и во вкладке «Заведения»
  function setCategory(key) {
    state.category = VCATS[key] ? key : 'all';
    $$('[data-cat]').forEach((b) => b.classList.toggle('is-active', b.dataset.cat === state.category));
    renderList();
    syncUrl();
    syncSide();
  }

  function setPill(key, on) {
    on ? state.pills.add(key) : state.pills.delete(key);
    $$(`[data-pill="${key}"]`).forEach((b) => {
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', String(on));
    });
    if (key === 'near' && on && !here) locate();
    renderList();
    syncSide();
  }
  $('#cats').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-cat]');
    if (btn) setCategory(btn.dataset.cat);
  });
  $('#vcats').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-cat]');
    if (btn) setCategory(btn.dataset.cat);
    const pill = e.target.closest('[data-pill]');
    if (pill) setPill(pill.dataset.pill, !state.pills.has(pill.dataset.pill));
  });

  $('#pills').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-pill]');
    if (btn) setPill(btn.dataset.pill, !state.pills.has(btn.dataset.pill));
  });

  // Результаты ниже баннера: при начале поиска прокручиваем к ним, чтобы было видно, что поиск сработал
  const showResults = () => {
    const head = $('#offers').previousElementSibling;
    if (head.getBoundingClientRect().top > window.innerHeight * 0.6) {
      const top = head.getBoundingClientRect().top + window.scrollY - $('.topbar').getBoundingClientRect().bottom - 12;
      window.scrollTo({ top, behavior: 'smooth' });
    }
  };
  $('#search').addEventListener('input', (e) => {
    const was = state.search;
    state.search = norm(e.target.value);
    const onVenues = !$('[data-view="venues"]').hidden;
    if (!onVenues && $('[data-view="list"]').hidden) switchTab('list');
    renderList();
    if (state.search && !was && !onVenues) showResults();
  });
  $('#search').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); if (state.search) showResults(); }
  });

  // ===== Поиск в шапке: на телефоне при нажатии поле растёт влево, логотип сжимается в кружок,
  // под полем — подсказки (недавние, категории, заведения). Закончил искать — всё возвращается. =====
  const sInput = $('#search');
  const sBox = sInput.closest('.search');
  const topbar = $('.topbar');
  const MOBILE = window.matchMedia('(max-width: 959px)');
  $('.topbar .logo').insertAdjacentHTML('beforeend', '<img class="logo__mini" src="../img/logo.svg" alt="" width="34" height="34">');
  sBox.insertAdjacentHTML('beforeend', `<button type="button" class="search__x" aria-label="${L('Очистить', 'Тазалау')}">×</button>`);
  topbar.insertAdjacentHTML('beforeend', '<div class="ssug" id="ssug" hidden></div>');
  const sug = $('#ssug');
  // Короткая подсказка в узком поле, полная — когда поле раскрыто (lang.js её не трогает)
  sInput.removeAttribute('data-kk-placeholder');
  const PH_FULL = L('Кофе, выпечка, кафе…', 'Кофе, тоқаш, кафе…');
  const PH_SHORT = L('Найти', 'Іздеу');
  const setPH = () => { sInput.placeholder = MOBILE.matches && !topbar.classList.contains('is-searching') ? PH_SHORT : PH_FULL; };
  setPH();
  MOBILE.addEventListener('change', setPH);

  const RECENT_KEY = 'bb_recent_search';
  const recent = () => { try { return JSON.parse(localStorage.getItem(RECENT_KEY)) || []; } catch (e) { return []; } };
  const remember = (q) => {
    q = String(q || '').trim();
    if (q.length < 2) return;
    try { localStorage.setItem(RECENT_KEY, JSON.stringify([q, ...recent().filter((x) => norm(x) !== norm(q))].slice(0, 4))); } catch (e) { /* ничего */ }
  };
  // Совпавшую часть названия выделяем цветом (если набрано теми же буквами)
  const mark = (text, raw) => {
    const q = raw.trim().toLowerCase();
    const i = q ? text.toLowerCase().indexOf(q) : -1;
    return i < 0 ? esc(text) : `${esc(text.slice(0, i))}<mark>${esc(text.slice(i, i + q.length))}</mark>${esc(text.slice(i + q.length))}`;
  };
  const catOfVenue = (v) => Object.values(VCATS).find((c) => c.types.includes(v.type))?.icon || 'all';
  const venuePic = (v) => (Store.photoUrl(v.photo)
    ? `<img src="${esc(Store.photoUrl(v.photo))}" alt="" loading="lazy">`
    : `<img class="is-cat" src="img/cats/${catOfVenue(v)}.svg?v=4" alt="">`);

  function renderSug() {
    const raw = sInput.value;
    const q = norm(raw);
    let html = '';
    if (!q) {
      const rec = recent();
      if (rec.length) {
        html += `<div class="ssug__h">${L('Недавние', 'Соңғы іздеулер')}</div>
          <div class="ssug__chips">${rec.map((r) => `<button type="button" class="ssug__chip" data-q="${esc(r)}">${icon('clock')}${esc(r)}</button>`).join('')}</div>`;
      }
      html += `<div class="ssug__h">${L('Что ищем?', 'Не іздейміз?')}</div>
        <div class="ssug__cats">${Object.entries(VCATS).map(([k, c]) => `<button type="button" class="ssug__cat" data-scat="${k}"><img src="img/cats/${c.icon}.svg?v=4" alt="" width="40" height="40"><span>${c.label}</span></button>`).join('')}</div>`;
    } else {
      const cats = Object.entries(VCATS).filter(([, c]) => norm(c.label).includes(q) || norm(c.of).includes(q) || c.types.some((t) => norm(t).includes(q)));
      const items = Store.venues().filter(venueFound).map((v) => [v, venueStats(v).left]).sort((a, b) => b[1] - a[1]).slice(0, 5);
      html += cats.map(([k, c]) => `<button type="button" class="ssug__row" data-scat="${k}">
          <span class="ssug__ic"><img class="is-cat" src="img/cats/${c.icon}.svg?v=4" alt=""></span>
          <span class="ssug__t"><b>${c.label}</b><small>${L(`Все ${c.of}`, `Барлық ${c.of}`)}</small></span></button>`).join('');
      html += items.map(([v, left]) => `<button type="button" class="ssug__row" data-vid="${esc(v.id)}">
          <span class="ssug__ic">${venuePic(v)}</span>
          <span class="ssug__t"><b>${mark(v.name, raw)}</b><small>${esc([typeLabel(v.type), v.address].filter(Boolean).join(' · '))}</small></span>
          <span class="ssug__n${left ? '' : ' is-0'}">${left ? `${left} ${L(plural(left, ['пакет', 'пакета', 'пакетов']), 'пакет')}` : L('нет пакетов', 'пакет жоқ')}</span></button>`).join('');
      html += cats.length || items.length
        ? `<button type="button" class="ssug__all" data-sall>${L('Показать все результаты', 'Барлық нәтижені көрсету')} ${icon('arrow')}</button>`
        : `<div class="ssug__none">${bagMood('search')}<p>${L('Ничего не нашлось.<br>Попробуй «кофе» или «выпечка».', 'Ештеңе табылмады.<br>«Кофе» не «тоқаш» деп көр.')}</p></div>`;
    }
    sug.innerHTML = html;
  }
  // На компьютере подсказки — ровно под полем, на телефоне — на всю ширину шапки (buyer.css)
  function placeSug() {
    if (MOBILE.matches) { sug.style.left = ''; sug.style.width = ''; return; }
    const r = sBox.getBoundingClientRect();
    const t = topbar.getBoundingClientRect();
    sug.style.left = `${r.left - t.left}px`;
    sug.style.width = `${Math.max(r.width, 380)}px`;
  }
  let closeT;
  function openSug() {
    clearTimeout(closeT);
    topbar.classList.add('is-searching');
    setPH();
    renderSug();
    placeSug();
    sug.hidden = false;
  }
  function closeSug() {
    topbar.classList.remove('is-searching');
    sug.hidden = true;
    setPH();
  }
  const setQuery = (q) => { sInput.value = q; sInput.dispatchEvent(new Event('input', { bubbles: true })); };

  sInput.addEventListener('focus', openSug);
  sInput.addEventListener('input', () => { if (document.activeElement === sInput) { if (sug.hidden) openSug(); else renderSug(); } });
  sInput.addEventListener('blur', () => { closeT = setTimeout(closeSug, 150); });
  sInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') remember(sInput.value);
    if (e.key === 'Escape') sInput.blur();
  });
  // Нажатие по подсказке не должно уводить фокус из поля раньше времени
  sug.addEventListener('mousedown', (e) => e.preventDefault());
  sug.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.q != null) { setQuery(b.dataset.q); return; }
    if (b.dataset.scat) {
      setQuery('');
      sInput.blur();
      if (!$('[data-view="venues"]').hidden || !$('[data-view="list"]').hidden) setCategory(b.dataset.scat);
      else { switchTab('list'); setCategory(b.dataset.scat); }
      return;
    }
    if (b.dataset.vid) { remember(Store.venue(b.dataset.vid)?.name); sInput.blur(); openVenue(b.dataset.vid); return; }
    if ('sall' in b.dataset) { remember(sInput.value); sInput.blur(); if (state.search) showResults(); }
  });
  const sX = sBox.querySelector('.search__x');
  sX.addEventListener('mousedown', (e) => e.preventDefault());
  sX.addEventListener('click', (e) => { e.preventDefault(); setQuery(''); sInput.focus(); });
  window.addEventListener('resize', () => { if (!sug.hidden) placeSug(); });

  // ===== Витрина =====
  function matches(o) {
    const v = Store.venue(o.venueId);
    const left = Store.available(o);
    if (!inCat(v, state.category)) return false;
    if (!findIn(`${venueText(v)} ${offerText(o)}`)) return false;
    if (state.pills.has('discount') && discount(o) < 60) return false;
    if (state.pills.has('cheap') && Store.buyerPrice(o) > CHEAP) return false;
    if (state.pills.has('last') && !(left > 0 && left <= 2)) return false;
    if (state.pills.has('fav') && !isFav(o.venueId)) return false;
    if (state.pills.has('near') && here && !isNear(v)) return false;
    // «Скоро выдача»: уже выдают или начнут в ближайший час
    if (state.pills.has('soon')) { const s = slotOf(o); if (!(s.kind === 'now' || (s.kind === 'soon' && s.wait <= 60))) return false; }
    return true;
  }

  function renderList() {
    const all = Store.offers();
    const now = nowMin();
    const open = all.filter((o) => Store.available(o) && slotOf(o, now).kind !== 'ended');
    const total = open.reduce((sum, o) => sum + Store.available(o), 0);
    const venuesOpen = new Set(open.map((o) => o.venueId)).size;
    // Пусто, потому что время выдачи прошло, или потому что всё разобрали
    const ended = all.some((o) => Store.available(o) && slotOf(o, now).kind === 'ended');
    const emptyTitle = ended ? L('Выдача на сегодня закончилась', 'Бүгінгі беру аяқталды')
      : all.length ? L('Пакеты на сегодня разобрали', 'Бүгінгі пакеттер таусылды') : L('Пакетов пока нет', 'Әзірге пакет жоқ');

    // Плашка на телефоне: сколько пакетов и когда ближайшая выдача
    const nowVenues = new Set(open.filter((o) => slotOf(o, now).kind === 'now').map((o) => o.venueId)).size;
    const next = open.filter((o) => slotOf(o, now).kind === 'soon').sort((a, b) => toMin(a.pickupFrom) - toMin(b.pickupFrom))[0];
    $('#today-title').textContent = total
      ? L(`${total} ${plural(total, ['пакет', 'пакета', 'пакетов'])} со скидкой`, `${total} пакет жеңілдікпен`) : emptyTitle;
    $('#today-sub').innerHTML = nowVenues
      ? `<i class="today__dot"></i>${L(`Сейчас выдают в ${nowVenues} ${plural(nowVenues, ['заведении', 'заведениях', 'заведениях'])}`, `Қазір ${nowVenues} мекемеде беріп жатыр`)}`
      : next ? L(`Ближайшая выдача в ${esc(next.pickupFrom)} · через ${dur(slotOf(next, now).wait)}`,
        `Жақын беру уақыты — ${esc(next.pickupFrom)} · ${dur(slotOf(next, now).wait)} кейін`)
      : pushOn() && !window.BBPush.has('all')
        ? `<button type="button" class="today__tg today__tg--push" data-push="all" data-push-on="" data-inline="1">${icon('bell')}${L('Сообщить на телефон, когда появятся', 'Пакеттер шыққанда телефонға хабарлау')}</button>`
      : tgOn() && Store.CONFIG.telegramBot
        ? `<a class="today__tg" href="https://t.me/${encodeURIComponent(Store.CONFIG.telegramBot)}?start=all" target="_blank" rel="noopener">${icon('bell')}${L('Сообщить в Telegram, когда появятся', 'Пакеттер шыққанда Telegram-ға хабарлау')}</a>`
        : L('Новые пакеты появляются к вечеру — загляни завтра', 'Жаңа пакеттер кешке қарай шығады — ертең кіріп көр');

    // Карточка «Сегодня в Актау» в баннере (компьютер); при фильтре/поиске баннер прячем — сразу результаты
    $('.hero').classList.toggle('is-off', state.category !== 'all' || Boolean(state.search) || state.pills.size > 0);
    $('#hero-num').textContent = total;
    $('#hero-unit').textContent = L(`${plural(total, ['пакет', 'пакета', 'пакетов'])} со скидкой`, 'пакет жеңілдікпен');
    $('#hero-sub').textContent = total
      ? [L(`в ${venuesOpen} ${plural(venuesOpen, ['заведении', 'заведениях', 'заведениях'])}`, `${venuesOpen} мекемеде`),
        nowVenues ? L('выдача уже идёт', 'беру басталды')
          : next ? L(`ближайшая выдача в ${next.pickupFrom}`, `жақын беру уақыты — ${next.pickupFrom}`) : ''].filter(Boolean).join(' · ')
      : L(`${emptyTitle}. Загляни завтра!`, `${emptyTitle}. Ертең кіріп көр!`);

    // Счётчики в плитках категорий (видны только на компьютере)
    $$('[data-count]').forEach((el) => {
      const key = el.dataset.count;
      const n = all.filter((o) => inCat(Store.venue(o.venueId), key)).reduce((s, o) => s + Store.available(o), 0);
      el.textContent = n ? L(`${n} ${plural(n, ['пакет', 'пакета', 'пакетов'])}`, `${n} пакет`) : L('пока нет', 'әзірге жоқ');
    });

    const list = all.filter(matches).sort((a, b) =>
      (Store.available(b) > 0) - (Store.available(a) > 0)
      || (state.pills.has('near') && here ? byDistance(Store.venue(a.venueId), Store.venue(b.venueId)) : 0)
      || toMin(a.pickupFrom) - toMin(b.pickupFrom) || discount(b) - discount(a));

    // «5 предложений» / «5 ұсыныс»
    const offersN = (n) => L(`${n} ${plural(n, ['предложение', 'предложения', 'предложений'])}`, `${n} ұсыныс`);
    $('#list-count').textContent = list.length ? offersN(list.length) : '';
    // Лента по времени: «можно забирать сейчас», дальше по часам, в конце — закончившиеся
    const groups = new Map();
    list.forEach((o) => {
      const s = slotOf(o, now);
      const key = s.kind === 'now' ? 'a' : s.kind === 'ended' ? 'z' : `s${String(s.hour).padStart(2, '0')}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(o);
    });
    const keys = [...groups.keys()].sort();
    const slotHead = (key, n) => {
      const title = key === 'a' ? `<i class="slot__dot"></i>${L('Можно забирать сейчас', 'Қазір алып кетуге болады')}`
        : key === 'z' ? L('Выдача на сегодня закончилась', 'Бүгінгі беру аяқталды')
        : `${L('Выдача', 'Беру')} ${hh(+key.slice(1))}–${hh(+key.slice(1) + 1)}`;
      return `<div class="slot${key === 'z' ? ' is-ended' : ''}" id="slot-${key}"><h3>${title}</h3><span>${offersN(n)}</span></div>`;
    };

    // На компьютере пустые клетки в конце группы — подсказка, что дальше (кроме последней группы)
    const nextHint = (i) => {
      const k = keys[i + 1];
      const g = fillGap(groups.get(keys[i]).length);
      if (!k || !g) return '';
      const n = groups.get(k).length;
      const what = k === 'z' ? L('закончившиеся', 'аяқталғандар') : L(`выдача с ${hh(+k.slice(1))}`, `${hh(+k.slice(1))} бастап беру`);
      return `<button type="button" class="slot-more" style="--span:${g}" data-jump="${k}">
        <span class="slot-more__ico">${icon('clock')}</span>
        <span><b>${L('Дальше', 'Әрі қарай')} — ${what}</b>${L(`${offersN(n)} ниже ↓`, `төменде ${offersN(n)} ↓`)}</span></button>`;
    };

    // На компьютере пакеты идут в 3 колонки: пустое место в последнем ряду занимает подсказка
    const gap = keys.length ? fillGap(groups.get(keys[keys.length - 1]).length) : 0;
    const more = gap ? `
      <div class="ocard-more" style="--span:${gap}">
        <span class="ocard-more__ico">${icon('clock')}</span>
        <div>
          <b>${L('Новые пакеты появляются к вечеру', 'Жаңа пакеттер кешке қарай шығады')}</b>
          <p>${L('Заведения выкладывают остатки за 1–2 часа до закрытия. Загляни позже или посмотри, кто рядом.',
            'Мекемелер жабылуға 1–2 сағат қалғанда қалған тағамды салады. Кейінірек кіріп көр немесе жақын маңдағыларды қара.')}</p>
        </div>
        <button type="button" class="btn btn--small" data-go-map>${icon('map')}${L('Открыть карту', 'Картаны ашу')}</button>
      </div>` : '';
    $('#offers').innerHTML = list.length
      ? keys.map((k, i) => slotHead(k, groups.get(k).length) + groups.get(k).map((o) => offerHTML(o, now)).join('') + nextHint(i)).join('') + more
      : state.pills.has('fav') && !favs.size
        ? emptyHTML('heart', L(`В избранном пока пусто.<br>Нажми ${icon('heart')} на карточке, чтобы следить за любимыми заведениями.`,
          `Таңдаулыларда әзірге ештеңе жоқ.<br>Сүйікті мекемелеріңді бақылау үшін карточкадағы ${icon('heart')} белгісін бас.`))
        : state.pills.has('near') && here ? nearEmpty(all)
        : !all.length && !state.search && state.category === 'all' && !state.pills.size
          ? emptyHTML('sleep', L('Сегодня пакетов пока нет.<br>Заведения выкладывают остатки к вечеру — загляни позже.', 'Бүгін әзірге пакет жоқ.<br>Мекемелер қалған тағамды кешке қарай салады — кейінірек кіріп көр.'))
          : emptyHTML('search', L('Ничего не нашлось.<br>Попробуй другую категорию или убери фильтры.', 'Ештеңе табылмады.<br>Басқа санатты таңдап көр немесе сүзгілерді алып таста.'));

    renderPartners();
    renderMini();
  }

  // ===== Мини-карта на главной: точки заведений с числом пакетов. Карта грузится, только когда блок виден =====
  let mini = null;
  let miniMarkers = [];
  function renderMini() {
    const venues = Store.venues().filter((v) => Maps.pointOf(v));
    const show = state.category === 'all' && !state.search && venues.length > 0;
    $('#minimap').hidden = !show;
    if (!show || !mini) return;
    const LF = Maps.lib();
    miniMarkers.forEach((m) => m.remove());
    miniMarkers = venues.map((v) => {
      const p = Maps.pointOf(v);
      const { left } = venueStats(v);
      return LF.marker([p.lat, p.lng], {
        interactive: false, keyboard: false,
        icon: LF.divIcon({ className: '', html: `<div class="bpin bpin--mini${left ? '' : ' is-empty'}"><svg viewBox="0 0 76 77" aria-hidden="true"><use href="#bbm-bag"/></svg><span>${left}</span></div>`, iconSize: [30, 34], iconAnchor: [15, 32] }),
      }).addTo(mini);
    });
    const pts = venues.map((v) => { const p = Maps.pointOf(v); return [p.lat, p.lng]; });
    mini.invalidateSize();
    // полоска низкая — не вписываем все точки, а показываем центр города заведений
    mini.setView(LF.latLngBounds(pts).getCenter(), 13);
  }
  async function startMini() {
    if (mini) return;
    try { await Maps.load(); } catch (e) { $('#minimap').hidden = true; return; }
    if (mini) return;
    mini = Maps.create($('#minimap-map'), Maps.AKTAU, 13, {
      zoomControl: false, dragging: false, touchZoom: false, scrollWheelZoom: false,
      doubleClickZoom: false, boxZoom: false, keyboard: false,
    });
    renderMini();
  }
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { io.disconnect(); startMini(); }
    }, { rootMargin: '200px' });
    io.observe($('#minimap'));
  } else {
    startMini();
  }
  $('#minimap-near').addEventListener('click', () => {
    setPill('near', true);
    // после перерисовки списка — к пакетам (с учётом закреплённой шапки)
    setTimeout(() => {
      const top = $('#list-count').closest('.sechead').getBoundingClientRect().top + window.scrollY - ($('.topbar')?.offsetHeight || 0) - 12;
      window.scrollTo({ top, behavior: 'smooth' });
    }, 120);
  });

  // «Рядом» ничего нет — подсказываем, где ближайший пакет
  function nearEmpty(all) {
    const nearest = [...new Set(all.filter((o) => Store.available(o) > 0).map((o) => Store.venue(o.venueId)))]
      .filter((v) => v && distKm(v)).sort(byDistance)[0];
    const hint = nearest ? L(`<br>Ближайшее — ${esc(nearest.name)}, ${distLabel(nearest)}.`, `<br>Ең жақыны — ${esc(nearest.name)}, ${distLabel(nearest)}.`) : '';
    return `<div class="empty empty--art">${bagMood('search')}<p>${L(`В радиусе ${NEAR_KM} км от тебя пакетов нет.`, `Саған ${NEAR_KM} км жерде пакет жоқ.`)}${hint}</p>
      <br><button type="button" class="btn btn--small" data-pill-off="near">${L('Показать все', 'Барлығын көрсету')}</button></div>`;
  }

  function offerHTML(o, now = nowMin()) {
    const v = Store.venue(o.venueId);
    const cat = CATEGORIES[o.category];
    const left = Store.available(o);
    const s = slotOf(o, now);
    const leftLabel = !left ? L('Разобрали', 'Таусылды') : left <= 2 ? L(`Осталось ${left}`, `${left} қалды`) : L(`${left} шт.`, `${left} дана`);
    return `
      <button class="ocard${left && s.kind !== 'ended' ? '' : ' is-soldout'}" data-offer="${o.id}">
        <span class="ocard__img ocard__img--${o.category}">
          ${photoOf(o, v)
            ? `<img class="ocard__photo" src="${esc(photoOf(o, v))}" alt="" loading="lazy">`
            : bagArt(o)}
          ${whenChip(o, s)}
          <span class="ocard__badge">−${discount(o)}%</span>
          <span class="ocard__left${left && left <= 2 ? ' is-hot' : ''}">${leftLabel}</span>
          ${favHTML(v)}
        </span>
        <span class="ocard__body">
          <span class="ocard__venue">
            <span class="ocard__logo">${logo(v)}</span>
            <span class="ocard__vname">${esc(v.name)}</span>
            ${v.rating ? `<span class="ocard__rating">${icon('star')}${v.rating}</span>` : ''}
          </span>
          <span class="ocard__title">${o.title ? esc(o.title) : `${L('Сюрприз-пакет', 'Тосынсый-пакет')} · ${cat.label}`}</span>
          <span class="ocard__meta">${icon('clock')}${L('Сегодня', 'Бүгін')} ${o.pickupFrom}–${o.pickupTo} · ${distLabel(v) || esc(v.district)}</span>
          <span class="ocard__price">${fmt(Store.buyerPrice(o))} <s>${fmt(o.oldPrice)}</s><span class="ocard__qty${left && left <= 2 ? ' is-hot' : ''}">${leftLabel}</span></span>
        </span>
      </button>`;
  }

  // ===== Заведения списком: нажатие — показать только их пакеты =====
  function venueStats(v) {
    const offers = Store.offersOf(v.id);
    const left = offers.reduce((s, o) => s + Store.available(o), 0);
    const slot = offers[0] ? `${offers[0].pickupFrom}–${offers[0].pickupTo}` : '';
    return { offers, left, slot };
  }

  function venueItemHTML(v, clickable = true) {
    const { left, slot } = venueStats(v);
    const tag = clickable ? 'button' : 'div';
    const meta = [v.type && typeLabel(v.type), v.address, distLabel(v)].filter(Boolean).map(esc).join(' · ');
    return `
      <${tag} class="vitem${left ? '' : ' is-empty'}"${clickable ? ` type="button" data-venue="${esc(v.name)}"` : ''}>
        <span class="vitem__logo">${logo(v)}</span>
        <span class="vitem__body">
          <span class="vitem__name">${esc(v.name)}</span>
          <span class="vitem__meta">${meta}</span>
          <span class="vitem__meta">${slot ? `${icon('clock')}${L('сегодня', 'бүгін')} ${slot}` : L('сегодня без пакетов', 'бүгін пакет жоқ')}</span>
        </span>
        ${favHTML(v)}
        <span class="vitem__side"><b>${left}</b><small>${L(plural(left, ['пакет', 'пакета', 'пакетов']), 'пакет')}</small></span>
      </${tag}>`;
  }

  // Сеть: точки с одинаковым названием (у каждой свой аккаунт) показываем одним брендом
  function brandsOf(venues) {
    const map = new Map();
    venues.forEach((v) => {
      const k = norm(v.name) || v.id;
      if (!map.has(k)) map.set(k, []);
      map.get(k).push(v);
    });
    return [...map.values()];
  }
  const pointsLabel = (n) => L(`${n} ${plural(n, ['точка', 'точки', 'точек'])}`, `${n} филиал`);
  const brandLogo = (group) => logo(group.find((v) => Store.photoUrl(v.photo)) || group[0]);
  function brandStats(group) {
    const st = group.map(venueStats);
    const slots = [...new Set(st.map((s) => s.slot).filter(Boolean))].sort();
    return { left: st.reduce((sum, s) => sum + s.left, 0), slot: slots[0] || '', more: slots.length > 1 };
  }

  function brandItemHTML(group) {
    if (group.length === 1) return venueItemHTML(group[0]);
    const { left, slot, more } = brandStats(group);
    const places = group.map((v) => v.district || v.address).filter(Boolean);
    const meta = `${L('Сеть', 'Желі')} · ${pointsLabel(group.length)}${places.length ? ': ' + places.join(', ') : ''}`;
    return `
      <button class="vitem${left ? '' : ' is-empty'}" type="button" data-venue="${esc(group[0].name)}">
        <span class="vitem__logo">${brandLogo(group)}</span>
        <span class="vitem__body">
          <span class="vitem__name">${esc(group[0].name)}</span>
          <span class="vitem__meta">${esc(meta)}</span>
          <span class="vitem__meta">${slot ? `${icon('clock')}${L('сегодня', 'бүгін')} ${slot}${more ? L(' и позже', ' және кейін') : ''}` : L('сегодня без пакетов', 'бүгін пакет жоқ')}</span>
        </span>
        <span class="vitem__side"><b>${left}</b><small>${L(plural(left, ['пакет', 'пакета', 'пакетов']), 'пакет')}</small></span>
      </button>`;
  }

  const venuesOf = (key) => Store.venues()
    .filter((v) => inCat(v, key) && venueFound(v) && (!state.pills.has('fav') || isFav(v.id)))
    .map((v) => [v, venueStats(v).left])
    .sort((a, b) => (state.pills.has('near') && here ? byDistance(a[0], b[0]) : 0) || b[1] - a[1])
    .map(([v]) => v);

  function renderPartners() {
    // Чипы категорий во вкладке «Заведения» — с числом заведений
    // Категории — плитки с 3D-картинкой, как на главной; под ними «Рядом» и «Избранные»
    $('#vcats').innerHTML = `<div class="vcats">${CAT_LIST.map(([key, label, ic]) => {
      const n = Store.venues().filter((v) => inCat(v, key)).length;
      return `<button type="button" class="vcat vcat--${key}${key === state.category ? ' is-active' : ''}${n ? '' : ' is-empty'}" data-cat="${key}">
        <span class="vcat__img"><img src="img/cats/${ic}.svg?v=4" alt="" width="48" height="48"></span>
        <span class="vcat__label">${label}</span><span class="vcat__n">${n}</span></button>`;
    }).join('')}</div>`
      + [['near', 'locate', L('Рядом', 'Жақын маңда')], ['fav', 'heart', `${L('Избранные', 'Таңдаулылар')}<small>${favs.size}</small>`]].map(([key, ic, label]) =>
        `<button type="button" class="chip chip--line${state.pills.has(key) ? ' is-active' : ''}" data-pill="${key}" aria-pressed="${state.pills.has(key)}">${icon(ic)}${label}</button>`).join('');

    const venues = venuesOf(state.category);
    const nb = brandsOf(venues).length;
    $('#venues-count').innerHTML = nb
      ? `<b>${nb}</b> ${L(plural(nb, ['заведение', 'заведения', 'заведений']), 'мекеме')}` : '';
    $('#partners').innerHTML = venueListHTML(venues);
    $('#tg-all').innerHTML = tgHTML(null, { wide: true });

    // «Наши партнёры»: карточки с фото и парой слов о заведении. Сначала те, у кого сегодня есть пакеты, потом с фото
    const strip = brandsOf(Store.venues()).map((g) => {
      const withPhoto = g.find((v) => Store.photoUrl(v.photo));
      return { g, s: brandStats(g), photo: withPhoto && Store.photoUrl(withPhoto.photo), about: (g.find((v) => v.about) || {}).about || '' };
    }).sort((a, b) => (b.s.left > 0) - (a.s.left > 0) || !!b.photo - !!a.photo || !!b.about - !!a.about).slice(0, 8);
    $('#pstrip-wrap').hidden = !strip.length || state.category !== 'all';
    $('#pstrip').innerHTML = strip.map(({ g, s, photo, about }) => {
      const v = g[0];
      const cat = (Store.TYPE_DEFAULTS[v.type] || Store.TYPE_DEFAULTS['Другое']).category;
      const meta = g.length > 1 ? `${typeLabel(v.type)} · ${pointsLabel(g.length)}` : [typeLabel(v.type), v.district].filter(Boolean).join(' · ');
      return `
      <button type="button" class="pcard${s.left ? ' has-offers' : ''}" data-venue="${esc(v.name)}">
        <span class="pcard__img ocard__img--${cat}">${photo ? `<img src="${esc(photo)}" alt="" loading="lazy">` : esc(v.emoji)}
          ${s.left ? `<span class="pcard__status"><i></i>${L('Сегодня', 'Бүгін')} ${esc(s.slot)}</span>` : ''}</span>
        <span class="pcard__body">
          <b>${esc(v.name)}</b>
          <span class="pcard__meta">${esc(meta)}</span>
          ${about ? `<span class="pcard__about">${esc(about)}</span>` : ''}
        </span>
      </button>`;
    }).join('');
    const nv = Store.venues().length;
    $('#fact-venues').textContent = nv;
    $('#fact-venues-l').textContent = L(`${plural(nv, ['заведение-партнёр', 'заведения-партнёра', 'заведений-партнёров'])} в Актау`, 'Ақтаудағы серіктес мекеме');

    // Под пакетами — заведения выбранной категории («Заведения: кофейни»)
    const picked = state.category !== 'all';
    $('#cat-venues-head').hidden = !picked;
    $('#cat-venues').hidden = !picked;
    if (picked) {
      $('#cat-venues-title').textContent = `${L('Заведения', 'Мекемелер')}: ${VCATS[state.category].of}`;
      $('#cat-venues').innerHTML = venueListHTML(venuesOf(state.category));
    }
  }

  function venueListHTML(venues) {
    // На компьютере пустое место в последнем ряду занимает приглашение для заведений
    const groups = brandsOf(venues);
    const gap = fillGap(groups.length, vcols());
    const join = gap ? `
      <a class="vitem-more" href="partner.html" style="--span:${gap}">
        <span class="vitem-more__ico">${icon('bag')}</span>
        <span><b>${L('Здесь может быть ваше заведение', 'Мұнда сіздің мекемеңіз болуы мүмкін')}</b>${L('Продавайте остатки дня вместо того, чтобы выбрасывать. Подключение бесплатно.', 'Күннің қалған тағамын лақтырмай, сатыңыз. Қосылу тегін.')}</span>
        <span class="vitem-more__go">${L('Подключиться →', 'Қосылу →')}</span>
      </a>` : '';
    return venues.length
      ? groups.map(brandItemHTML).join('') + join
      : state.search ? emptyHTML('search', L('Такого заведения пока нет.<br>Проверь название или очисти поиск.', 'Әзірге мұндай мекеме жоқ.<br>Атауын тексер немесе іздеуді тазала.'))
      : state.pills.has('fav') ? emptyHTML('heart', L(`Здесь будут избранные заведения.<br>Нажми ${icon('heart')} на заведении, чтобы добавить.`, `Мұнда таңдаулы мекемелер болады.<br>Қосу үшін мекемедегі ${icon('heart')} белгісін бас.`))
      : state.category !== 'all' ? emptyHTML('sleep', L('Заведений этого типа пока нет.', 'Бұл түрдегі мекемелер әзірге жоқ.'))
      : emptyHTML('sleep', L('Скоро здесь появятся заведения.', 'Жақында мұнда мекемелер пайда болады.'));
  }

  // Нажали на заведение: одна точка — открываем её витрину, сеть из нескольких точек — пакеты всей сети в списке
  function openVenueOffers(e) {
    const btn = e.target.closest('[data-venue]');
    if (!btn) return;
    const same = Store.venues().filter((v) => norm(v.name) === norm(btn.dataset.venue));
    if (same.length === 1) { openVenue(same[0].id); return; }
    $('#search').value = btn.dataset.venue;
    state.search = norm(btn.dataset.venue);
    switchTab('list');
    renderList();
    $('#offers').previousElementSibling.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  $('#partners').addEventListener('click', openVenueOffers);
  $('#cat-venues').addEventListener('click', openVenueOffers);
  $('#pstrip').addEventListener('click', openVenueOffers);

  // ===== Витрина заведения =====
  // Нарисованный фасад: вывеска, полосатый навес в цвет типа заведения, окно, дверь с табличкой,
  // а на полке перед окном — пакеты этого заведения с ценами. «Подходим» к фасаду, навес раскрывается,
  // окно загорается, пакеты падают на полку. Всё на CSS и SVG, без 3D-библиотек; объём — слоями,
  // которые чуть сдвигаются за мышкой или при наклоне телефона (Android).
  // Рисунок витрины — в vitrina.js (общий с предпросмотром в кабинете заведения)
  const vtSceneHTML = (v, offers) => Vitrina.sceneHTML(v, offers, { kindOf: (o) => slotOf(o).kind });

  function openVenue(id) {
    const v = Store.venue(id);
    if (!v) return;
    const offers = Store.offersOf(v.id);
    const p = Maps.pointOf(v);
    const meta = [typeLabel(v.type), v.address, distLabel(v), v.rating ? `★ ${v.rating}` : ''].filter(Boolean).map(esc).join(' · ');
    const route = p && !p.approx
      ? `<a class="btn btn--light" target="_blank" rel="noopener" href="${routeUrl(p)}">${icon('arrow')}${L('Маршрут', 'Бағыт')}</a>` : '';
    sheetBody.innerHTML = `
      <button class="sheet__close" type="button" data-close aria-label="${L('Закрыть', 'Жабу')}">×</button>
      ${vtSceneHTML(v, offers)}
      <div class="vt-info">
        <div class="vt-info__head">
          <h2>${esc(v.name)}</h2>
          ${favHTML(v)}
        </div>
        <p class="vt-info__meta">${meta}</p>
        ${v.about ? `<p class="vt-info__about">${esc(v.about)}</p>` : ''}
        <div class="vt-info__btns">
          ${route}
          ${p ? `<button type="button" class="btn btn--light" data-vt-map="${esc(v.id)}">${icon('map')}${L('На карте', 'Картада')}</button>` : ''}
        </div>
      </div>
      ${offers.length ? `<h3 class="vt-list" id="vt-list">${L('Пакеты на сегодня', 'Бүгінгі пакеттер')}</h3>
        <div class="vt-offers">${offers.map((o) => offerHTML(o)).join('')}</div>` : ''}
      ${tgHTML(v)}
    `;
    sheetBody.dataset.venue = v.id;
    if (!sheet.open) sheet.showModal();
    sheetBody.scrollTop = 0;
    sheet.scrollTop = 0;
  }

  // Объём: слои витрины чуть сдвигаются за мышкой (компьютер) или при наклоне телефона (Android;
  // на iPhone для этого нужно отдельное разрешение — там витрина просто стоит ровно)
  let vtFrame = 0;
  function vtTilt(x, y) {
    const el = sheet.open && $('.vt', sheetBody);
    if (!el || vtFrame) return;
    vtFrame = requestAnimationFrame(() => {
      vtFrame = 0;
      el.style.setProperty('--px', Math.max(-1, Math.min(1, x)).toFixed(3));
      el.style.setProperty('--py', Math.max(-1, Math.min(1, y)).toFixed(3));
    });
  }
  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    sheet.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      const r = sheet.getBoundingClientRect();
      vtTilt(((e.clientX - r.left) / r.width) * 2 - 1, ((e.clientY - r.top) / r.height) * 2 - 1);
    });
    window.addEventListener('deviceorientation', (e) => {
      if (e.gamma == null) return;
      vtTilt(e.gamma / 25, (e.beta - 45) / 30);
    });
  }

  // «На карте»: закрываем витрину, открываем карту, она показывает город и «летит» к заведению
  function showVenueOnMap(id) {
    const v = Store.venue(id);
    const p = v && Maps.pointOf(v);
    if (!p) return;
    sheet.close();
    selectedVenue = id;
    switchTab('map');
    let tries = 0;
    const wait = setInterval(() => {
      tries += 1;
      if (!map && tries < 60) return;
      clearInterval(wait);
      if (!map) return;
      renderMap(false);
      setTimeout(() => map.flyTo([p.lat, p.lng], 16, { duration: 1.4 }), 250);
    }, 100);
  }

  $('#offers').addEventListener('click', (e) => {
    if (e.target.closest('[data-go-map]')) { switchTab('map'); return; }
    const off = e.target.closest('[data-pill-off]');
    if (off) { setPill(off.dataset.pillOff, false); return; }
    const jump = e.target.closest('[data-jump]');
    if (jump) { $(`#slot-${jump.dataset.jump}`).scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
    const btn = e.target.closest('[data-offer]');
    if (btn) openOffer(btn.dataset.offer);
  });

  // ===== Карточка пакета и бронь =====
  function openOffer(id, fromVenue = '') {
    const o = Store.offer(id);
    const v = Store.venue(o.venueId);
    const cat = CATEGORIES[o.category];
    const left = Store.available(o);
    const p = Store.profile();
    const slot = slotOf(o);
    const canBook = left && slot.kind !== 'ended';
    const maxQty = Math.min(left, MAX_QTY);

    sheetBody.innerHTML = `
      <button class="sheet__close" type="button" data-close aria-label="${L('Закрыть', 'Жабу')}">×</button>
      ${fromVenue ? `<button type="button" class="vt-back" data-vt="${esc(fromVenue)}">‹ ${L('Витрина', 'Витрина')} · ${esc(v.name)}</button>` : ''}
      <div class="sheet__hero ocard__img--${o.category}">${photoOf(o, v)
        ? `<img src="${esc(photoOf(o, v))}" alt="" loading="lazy" decoding="async">` : bagArt(o)}</div>
      <div class="osheet__head">
        <h2>${o.title ? esc(o.title) : `${L('Сюрприз-пакет', 'Тосынсый-пакет')} · ${cat.label}`}</h2>
        <p class="osheet__venue"><span class="ocard__logo">${logo(v)}</span><button type="button" class="osheet__vlink" data-vt="${esc(v.id)}">${esc(v.name)}</button> · ${esc(typeLabel(v.type))} · ${esc(v.district)}${v.rating ? ` · ★ ${v.rating}` : ''}</p>
        ${o.description ? `<p class="osheet__desc">${esc(o.description)}</p>` : ''}
        ${o.title ? `<span class="osheet__chip">${cat.emoji} ${cat.label}</span>` : ''}
      </div>
      <div class="bigprice">${fmt(Store.buyerPrice(o))} <s>${fmt(o.oldPrice)}</s> <span class="pill pill--warn">−${discount(o)}%</span></div>
      <div class="kv">
        <div><span>${L('Забрать', 'Алып кету')}</span><b>${L('сегодня', 'бүгін')} ${o.pickupFrom}–${o.pickupTo}${slot.kind === 'now' ? L(' · уже можно', ' · қазір болады') : slot.kind === 'soon' && slot.wait <= 180 ? L(` · через ${dur(slot.wait)}`, ` · ${dur(slot.wait)} кейін`) : ''}</b></div>
        <div><span>${L('Адрес', 'Мекенжай')}</span><b>${esc(v.address)}</b></div>
        <div><span>${L('Осталось', 'Қалды')}</span><b>${L(`${left} из ${o.qty}`, `${o.qty} ішінен ${left}`)}</b></div>
      </div>
      <div class="kv">
        <div><span>${L('Сбор сервиса', 'Сервистік алым')}</span><b>${feeHTML(Store.CONFIG.buyerFee)}</b></div>
        <div><span>${L('На кассе, Kaspi QR', 'Кассада, Kaspi QR')}</span><b id="bk-cash">${fmt(o.price)}</b></div>
      </div>
      <p class="hint">${L('Точный состав — сюрприз: заведение соберёт то, что осталось к вечеру.', 'Нақты құрамы — тосынсый: мекеме кешке қарай қалған тағамнан жинайды.')}</p>
      ${!canBook ? tgHTML(v) : ''}
      ${canBook ? `
        <form class="form" id="book-form" novalidate>
          <div class="row">
            <div class="field">
              <label for="bk-name">${L('Имя', 'Атың')}</label>
              <input id="bk-name" name="name" required autocomplete="given-name" value="${esc(p.name)}">
            </div>
            <div class="field">
              <label for="bk-phone">${L('Телефон', 'Телефон')}</label>
              <input id="bk-phone" name="phone" type="tel" required autocomplete="tel" placeholder="+7 701 123 45 67" value="${esc(p.phone)}">
            </div>
          </div>
          <label class="consent">
            <input type="checkbox" id="bk-consent" ${p.consent ? 'checked' : ''}>
            <span>${L('Согласен с <a href="terms.html" target="_blank">правилами</a> и <a href="privacy.html" target="_blank">обработкой данных</a>: имя и телефон передаются заведению для выдачи пакета',
              '<a href="terms.html" target="_blank">Ережелермен</a> және <a href="privacy.html" target="_blank">деректерді өңдеумен</a> келісемін: пакетті беру үшін атың мен телефоның мекемеге беріледі')}</span>
          </label>
          ${Store.mode === 'demo' ? `<p class="hint center">${L('Демо: деньги не списываются', 'Демо: ақша алынбайды')}</p>` : ''}
        </form>
        ${tgHTML(v)}` : ''}
      <div class="bookbar">
        <p class="bookbar__info">${icon('pin')}<span><b>${esc(v.name)}</b> · ${esc(v.address)} · ${L('забрать', 'алу')} ${o.pickupFrom}–${o.pickupTo}</span></p>
        ${canBook ? `
        <p class="error-text" id="bk-error"></p>
        <div class="bookbar__row">
          ${maxQty > 1 ? `<div class="stepper" role="group" aria-label="${L('Сколько пакетов', 'Неше пакет')}">
            <button type="button" data-step="-1" aria-label="${L('Меньше', 'Азырақ')}">−</button>
            <output id="bk-qty" aria-live="polite">1</output>
            <button type="button" data-step="1" aria-label="${L('Больше', 'Көбірек')}">+</button>
          </div>` : ''}
          <button class="btn bookbar__btn" type="submit" form="book-form" id="bk-submit">${bookLabel(o, 1)}</button>
        </div>` : `<button class="btn btn--block" disabled>${left ? L('Выдача на сегодня закончилась', 'Бүгінгі беру аяқталды') : L('Все пакеты разобрали', 'Барлық пакет таусылды')}</button>`}
      </div>
    `;

    sheetBody.dataset.venue = fromVenue;
    const form = $('#book-form', sheetBody);
    if (form) form.addEventListener('submit', (e) => { e.preventDefault(); submitBooking(o.id, form); });
    // − / + : сколько пакетов
    sheetBody.querySelectorAll('[data-step]').forEach((btn) => btn.addEventListener('click', () => {
      const out = $('#bk-qty', sheetBody);
      const q = Math.min(maxQty, Math.max(1, Number(out.value || out.textContent) + Number(btn.dataset.step)));
      out.value = q; out.textContent = q;
      $('#bk-submit', sheetBody).textContent = bookLabel(o, q);
      $('#bk-cash', sheetBody).textContent = fmt(o.price * q);
      sheetBody.querySelector('[data-step="-1"]').disabled = q <= 1;
      sheetBody.querySelector('[data-step="1"]').disabled = q >= maxQty;
    }));
    const minus = sheetBody.querySelector('[data-step="-1"]');
    if (minus) minus.disabled = true;
    if (!sheet.open) sheet.showModal();
  }

  const MAX_QTY = 5;   // пакетов в одной брони
  const BOOK_ERRORS = {
    not_enough: L('Столько пакетов уже не осталось — уменьши количество', 'Мұнша пакет қалмады — санын азайт'),
    bad_qty: L('Можно взять от 1 до 5 пакетов', '1-ден 5-ке дейін пакет алуға болады'),
    sold_out: L('Пока ты заполнял форму, пакеты закончились 😔', 'Сен форманы толтырып жатқанда пакеттер таусылып қалды 😔'),
    limit: L('На один номер можно держать не больше 3 броней в день', 'Бір нөмірге күніне 3 броньнан артық ұстауға болмайды'),
    too_many: L('Слишком много броней с этого интернета. Попробуй позже', 'Бұл интернеттен брондау тым көп. Кейінірек қайталап көр'),
    blocked: L('С этого номера бронь закрыта: 2 раза пакет забронировали, но не забрали. Если это ошибка — напиши нам',
      'Бұл нөмірден брондау жабық: пакет 2 рет брондалып, алынбай қалды. Егер бұл қате болса — бізге жаз'),
    bad_phone: L('Проверь номер телефона', 'Телефон нөмірін тексер'),
    bad_name: L('Проверь имя', 'Атыңды тексер'),
    not_found: L('Этот пакет уже снят с продажи', 'Бұл пакет сатылымнан алынып тасталды'),
    network: L('Нет связи с сервером. Проверь интернет и попробуй ещё раз', 'Сервермен байланыс жоқ. Интернетті тексеріп, қайта көр'),
  };

  // Кнопка брони с итоговой суммой: «Забронировать · 2 000 ₸»
  const bookLabel = (o, q = 1) => `${L('Забронировать', 'Брондау')} · ${fmt(Store.buyerPrice(o) * q)}`;

  // Сбор сервиса: на старте 0 ₸ — показываем обычный сбор зачёркнутым
  function feeHTML(fee, paid = false) {
    const regular = Store.CONFIG.regularFee;
    if (!fee) return `${regular ? `<s>${fmt(regular)}</s> ` : ''}${fmt(0)}${L(' — на старте бесплатно', ' — бастапқыда тегін')}`;
    return `${fmt(fee)}${paid && Store.mode === 'demo' ? L(' — оплачен', ' — төленді') : ''}`;
  }

  async function submitBooking(offerId, form) {
    const nameInput = $('#bk-name', form);
    const phoneInput = $('#bk-phone', form);
    const name = nameInput.value.trim();
    const phone = Store.normalizePhone(phoneInput.value);
    const error = $('#bk-error', sheetBody);
    const qty = Number($('#bk-qty', sheetBody)?.textContent || 1);
    if (!name) { error.textContent = L('Напиши имя — по нему тебя узнают на кассе', 'Атыңды жаз — кассада сені сол арқылы таниды'); nameInput.focus(); return; }
    if (!phone) { error.textContent = L('Проверь номер телефона: нужно 11 цифр, например +7 701 123 45 67', 'Телефон нөмірін тексер: 11 цифр керек, мысалы +7 701 123 45 67'); phoneInput.focus(); return; }
    if (!$('#bk-consent', form).checked) { error.textContent = L('Отметь согласие — без телефона заведение не сможет выдать пакет', 'Келісіміңді белгіле — телефонсыз мекеме пакетті бере алмайды'); return; }

    const btn = $('#bk-submit', sheetBody);
    btn.disabled = true;
    btn.textContent = L('Бронируем…', 'Брондап жатырмыз…');
    try {
      const b = await Store.book(offerId, { name, phone, qty });
      Store.saveProfile({ name, phone, consent: true });
      showBooked(b);
    } catch (err) {
      error.textContent = BOOK_ERRORS[err.message] || L('Не получилось забронировать. Попробуй ещё раз', 'Брондау мүмкін болмады. Қайта көр');
      btn.disabled = false;
      btn.textContent = bookLabel(Store.offer(offerId), qty);
      renderList();
    }
  }

  // Экран «Пакет забронирован»: крафт-пакет падает, клапан отлетает, изнутри выпрыгивают
  // круассан, багет, помидор и листик, вокруг искры. Только CSS-анимация, без библиотек;
  // при «уменьшить движение» сразу видна последняя картинка.
  const bookedScene = () => `
    <div class="bbk" aria-hidden="true">
      <svg viewBox="0 0 160 150">
        <defs>
          <radialGradient id="bbk-sh"><stop offset="0" stop-color="#5a3a14" stop-opacity=".3"/><stop offset="1" stop-color="#5a3a14" stop-opacity="0"/></radialGradient>
          <linearGradient id="bbk-front" x1="0" x2="1"><stop offset="0" stop-color="#fbdcb0"/><stop offset=".55" stop-color="#f1c48c"/><stop offset="1" stop-color="#dba567"/></linearGradient>
          <linearGradient id="bbk-side" x1="0" x2="1"><stop offset="0" stop-color="#c88f50"/><stop offset="1" stop-color="#a87138"/></linearGradient>
          <linearGradient id="bbk-fold" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#f3c88e"/><stop offset="1" stop-color="#d29a59"/></linearGradient>
          <linearGradient id="bbk-bread" x1="0" x2="1"><stop offset="0" stop-color="#f6cf8f"/><stop offset=".5" stop-color="#df9b4e"/><stop offset="1" stop-color="#b06a26"/></linearGradient>
          <radialGradient id="bbk-crois" cx="36%" cy="26%" r="82%"><stop offset="0" stop-color="#ffecbf"/><stop offset=".3" stop-color="#f8c46a"/><stop offset=".72" stop-color="#db8a33"/><stop offset="1" stop-color="#a5561a"/></radialGradient>
          <radialGradient id="bbk-tom" cx="35%" cy="30%" r="75%"><stop offset="0" stop-color="#ffa184"/><stop offset=".5" stop-color="#e65c3a"/><stop offset="1" stop-color="#a5301a"/></radialGradient>
          <radialGradient id="bbk-leaf" cx="35%" cy="30%" r="80%"><stop offset="0" stop-color="#9fdc8f"/><stop offset=".6" stop-color="#4c9a52"/><stop offset="1" stop-color="#2c6534"/></radialGradient>
          <radialGradient id="bbk-badge" cx="40%" cy="30%" r="80%"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#f1e4cf"/></radialGradient>
        </defs>
        <ellipse class="bbk__shadow" cx="84" cy="136" rx="46" ry="7" fill="url(#bbk-sh)"/>
        <g class="bbk__bag">
          <path d="M112 62l12-5 5 63-12 8z" fill="url(#bbk-side)" stroke="#7c4e20" stroke-opacity=".35" stroke-linejoin="round"/>
          <path d="M48 62l12-6h64l-12 6z" fill="#8a5a28"/>
          <g class="bbk__it bbk__it--4"><path d="M58 60c-6-11-1.5-21 9.5-23.5 4 9.5 2.5 18.5-4.5 25z" fill="url(#bbk-leaf)"/></g>
          <g class="bbk__it bbk__it--3"><path d="M90 62l12-34a6.6 6.6 0 0 1 12.4 4.6L102 66z" fill="url(#bbk-bread)" stroke="#8a4f18" stroke-opacity=".35"/>
            <path d="M103 38l5 2M100 46l5 2" stroke="#9a5a1e" stroke-width="2" stroke-linecap="round" opacity=".55"/></g>
          <g class="bbk__it bbk__it--2"><circle cx="61" cy="46" r="10" fill="url(#bbk-tom)" stroke="#8a2412" stroke-opacity=".35"/>
            <path d="M61 36c0-3 1.2-5 3.8-6.2" fill="none" stroke="#3f8a45" stroke-width="2.4" stroke-linecap="round"/>
            <ellipse cx="57.5" cy="42" rx="3" ry="1.8" fill="#fff" opacity=".6"/></g>
          <g class="bbk__it bbk__it--1"><g transform="translate(51 21) scale(.62)">
            <path d="M10 63c-4.5-6.5-1-15 7.5-17 4.5 5.5 4.5 13 0 19.5-3 1-5.5.3-7.5-2.5z" fill="url(#bbk-crois)"/>
            <path d="M86 63c4.5-6.5 1-15-7.5-17-4.5 5.5-4.5 13 0 19.5 3 1 5.5.3 7.5-2.5z" fill="url(#bbk-crois)"/>
            <path d="M18 52c-1-11.5 7.5-19 16-19 5.5 9.5 4.5 24.5-2 34.5-8.5 1-14-5.5-14-15.5z" fill="url(#bbk-crois)" stroke="#8a4512" stroke-opacity=".35"/>
            <path d="M78 52c1-11.5-7.5-19-16-19-5.5 9.5-4.5 24.5 2 34.5 8.5 1 14-5.5 14-15.5z" fill="url(#bbk-crois)" stroke="#8a4512" stroke-opacity=".35"/>
            <path d="M33.5 34c3.5-12 25.5-12 29 0 3 14.5-2 29-14.5 37.5-12.5-8.5-17.5-23-14.5-37.5z" fill="url(#bbk-crois)" stroke="#8a4512" stroke-opacity=".35"/>
            <path d="M37.5 43c6.5-2.6 14.5-2.6 21 0M37 53c7-2.6 15-2.6 22 0" fill="none" stroke="#9a4d14" stroke-width="2" stroke-linecap="round" opacity=".45"/>
          </g></g>
          <path d="M48 62h64l5 66H43z" fill="url(#bbk-front)" stroke="#a06a30" stroke-opacity=".35" stroke-linejoin="round"/>
          <path d="M55 62l.8 46-11 15" fill="none" stroke="#b47a3b" stroke-width="2" stroke-linecap="round" opacity=".4"/>
          <path d="M48 62h64" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity=".6"/>
          <circle cx="80" cy="95" r="14" fill="url(#bbk-badge)"/>
          <path d="M73.5 101c0-9 6.2-14 14.5-13.3-.7 9-6.2 14-14.5 13.3z" fill="url(#bbk-leaf)"/>
          <g class="bbk__flap">
            <path d="M45 52h68v10H45a5 5 0 0 1 0-10z" fill="url(#bbk-fold)" stroke="#a06a30" stroke-opacity=".35"/>
            <path d="M113 52l12-5v10l-12 5z" fill="#b97e40"/>
          </g>
        </g>
        <g fill="#f5b23e">
          <path class="bbk__sp bbk__sp--1" d="M30 40l2.2 5.8L38 48l-5.8 2.2L30 56l-2.2-5.8L22 48l5.8-2.2z"/>
          <path class="bbk__sp bbk__sp--2" d="M134 26l1.8 4.2L140 32l-4.2 1.8L134 38l-1.8-4.2L128 32l4.2-1.8z"/>
          <path class="bbk__sp bbk__sp--3" d="M140 78l1.5 3.5L145 83l-3.5 1.5L140 88l-1.5-3.5L135 83l3.5-1.5z" fill="#4c9a52"/>
          <path class="bbk__sp bbk__sp--4" d="M22 86l1.5 3.5L27 91l-3.5 1.5L22 96l-1.5-3.5L17 91l3.5-1.5z" fill="#e65c3a"/>
        </g>
      </svg>
    </div>`;

  function showBooked(b) {
    const o = Store.offer(b.offerId);
    const v = Store.venue(b.venueId);
    try { navigator.vibrate?.(30); } catch (e) { /* не везде есть вибрация */ }
    sheetBody.innerHTML = `
      <button class="sheet__close" type="button" data-close aria-label="${L('Закрыть', 'Жабу')}">×</button>
      <div class="center bbk-head">
        ${bookedScene()}
        <h2 style="padding:0">${L('Пакет забронирован', 'Пакет брондалды')}</h2>
        <p class="hint">${L('Покажи этот код на кассе', 'Осы кодты кассада көрсет')}</p>
      </div>
      <div class="code bbk-code">${b.code}</div>
      <div class="kv">
        <div><span>${L('Где', 'Қайда')}</span><b>${esc(v.name)}, ${esc(v.address)}</b></div>
        <div><span>${L('Когда', 'Қашан')}</span><b>${L('сегодня', 'бүгін')} ${o.pickupFrom}–${o.pickupTo}</b></div>
        <div><span>${L('Сбор сервиса', 'Сервистік алым')}</span><b>${feeHTML(b.fee, true)}</b></div>
        ${(b.qty || 1) > 1 ? `<div><span>${L('Пакетов', 'Пакет саны')}</span><b>${b.qty}</b></div>` : ''}
        <div><span>${L('На кассе', 'Кассада')}</span><b>${fmt(o.price * (b.qty || 1))} ${L('по Kaspi QR', 'Kaspi QR арқылы')}</b></div>
      </div>
      <button class="btn btn--block" type="button" data-close>${L('Готово', 'Дайын')}</button>
      <button class="btn btn--light btn--block" type="button" data-go-my>${L('Мои брони', 'Менің броньдарым')}</button>
    `;
  }

  sheet.addEventListener('click', (e) => {
    if (e.target === sheet || e.target.closest('[data-close]')) sheet.close();
    if (e.target.closest('[data-go-my]')) { sheet.close(); switchTab('my'); }
    // Витрина заведения: пакет на полке или карточка → бронь; «← витрина»; «На карте»; «+N»
    const vtOffer = e.target.closest('.vt [data-offer], .vt-offers [data-offer]');
    if (vtOffer) { openOffer(vtOffer.dataset.offer, sheetBody.dataset.venue); return; }
    const vt = e.target.closest('[data-vt]');
    if (vt) { openVenue(vt.dataset.vt); return; }
    const vtMap = e.target.closest('[data-vt-map]');
    if (vtMap) { showVenueOnMap(vtMap.dataset.vtMap); return; }
    if (e.target.closest('[data-vt-list]')) { $('#vt-list', sheetBody)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    const cancel = e.target.closest('[data-cancel]');
    if (cancel) cancelBooking(cancel);
  });

  // ===== Мои брони =====
  const STATUS = {
    booked: [L('Ждёт выдачи', 'Беруді күтуде'), 'pill--warn'],
    picked: [L('Получен', 'Алынды'), 'pill--done'],
    no_show: [L('Не забран', 'Алынбады'), 'pill--muted'],
    cancelled: [L('Отменена', 'Бас тартылды'), 'pill--muted'],
  };

  function renderMy() {
    const mine = Store.myBookings();
    const active = mine.filter((b) => b.status === 'booked').length;
    $$('.js-my-badge').forEach((badge) => {
      badge.hidden = !active;
      badge.textContent = active;
    });

    $('#my-list').innerHTML = mine.length ? mine.map((b) => {
      const o = b.offer || Store.offer(b.offerId);   // в рабочем режиме бронь несёт снимок пакета
      const v = b.venue || Store.venue(b.venueId) || { name: L('Заведение', 'Мекеме'), address: '' };
      const [label, cls] = STATUS[b.status] || [b.status, 'pill--muted'];
      return `
        <div class="ticket${b.status === 'booked' ? '' : ' is-past'}" data-my="${b.id}" role="button" tabindex="0" aria-label="${L(`Подробнее о брони ${b.code}`, `Бронь ${b.code}: толығырақ`)}">
          <div class="ticket__top">
            <span class="ticket__code">${b.code}</span>
            <span class="pill ${cls}">${label}</span>
          </div>
          <div class="rowitem__title">${esc(v.name)}</div>
          <div class="rowitem__meta">${o ? `${L('Сегодня', 'Бүгін')} ${o.pickupFrom}–${o.pickupTo} · ` : ''}${esc(v.address)}</div>
          ${o ? `<div class="rowitem__meta">${offerName({ ...o, title: o.title || Store.offer(b.offerId)?.title })}${(b.qty || 1) > 1 ? ` × ${b.qty}` : ''} · ${fmt(o.price * (b.qty || 1))}${b.status === 'booked' ? L(' — оплатить на кассе', ' — кассада төлеу') : ''}</div>` : ''}
          <div class="ticket__foot">
            ${b.status === 'booked' ? `<button class="btn btn--danger btn--tiny" data-cancel="${b.id}">${L('Отменить бронь', 'Броньды болдырмау')}</button>` : '<span></span>'}
            <span class="ticket__more">${L('Подробнее', 'Толығырақ')} ${icon('arrow')}</span>
          </div>
        </div>`;
    }).join('') : emptyHTML('ticket', L('Пока нет броней.<br>Выбери пакет на вкладке «Пакеты».', 'Әзірге бронь жоқ.<br>«Пакеттер» қойындысынан пакет таңда.'));
  }

  function cancelBooking(btn) {
    if (!confirm(L('Отменить бронь? Пакет достанется другому человеку.', 'Броньды болдырмайсың ба? Пакет басқа адамға беріледі.'))) return;
    btn.disabled = true;
    Store.cancel(btn.dataset.cancel)
      .then(() => { toast(L('Бронь отменена', 'Броньдан бас тартылды')); if (sheet.open && myOpen === btn.dataset.cancel) openMyBooking(myOpen); })
      .catch(() => { btn.disabled = false; toast(L('Не получилось отменить. Проверь интернет', 'Болдырмау мүмкін болмады. Интернетті тексер')); });
  }

  $('#my-list').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-cancel]');
    if (btn) { cancelBooking(btn); return; }
    const card = e.target.closest('[data-my]');
    if (card) openMyBooking(card.dataset.my);
  });
  $('#my-list').addEventListener('keydown', (e) => {
    const card = e.target.closest('[data-my]');
    if (card && e.target === card && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openMyBooking(card.dataset.my); }
  });

  // ===== Подробно о брони =====
  let myOpen = null;
  const clock = (ts) => {
    try { return new Intl.DateTimeFormat('ru-RU', { timeZone: 'Asia/Aqtau', hour: '2-digit', minute: '2-digit' }).format(ts); }
    catch (e) { return new Date(ts).toTimeString().slice(0, 5); }
  };

  // Что сейчас с бронью — одной фразой
  function myStatusNote(b, o) {
    if (b.status === 'picked') return ['done', L(`Пакет получен${b.pickedAt ? ` в ${clock(b.pickedAt)}` : ''}. Приятного аппетита!`, `Пакет алынды${b.pickedAt ? ` (${clock(b.pickedAt)})` : ''}. Ас болсын!`)];
    if (b.status === 'cancelled') return ['muted', L('Ты отменил эту бронь. Пакет достался другому человеку.', 'Сен бұл броньдан бас тарттың. Пакет басқа адамға берілді.')];
    if (b.status === 'no_show') return ['bad', L('Заведение отметило, что ты не пришёл за пакетом. После 2 таких отметок за 60 дней бронировать с этого номера будет нельзя.',
      'Мекеме сенің пакетке келмегеніңді белгіледі. 60 күн ішінде осындай 2 белгіден кейін бұл нөмірден брондауға болмайды.')];
    if (!o) return ['warn', L('Покажи код на кассе заведения.', 'Кодты мекеменің кассасында көрсет.')];
    const sl = slotOf(o);
    if (sl.kind === 'now') return ['ok', L(`Можно забирать прямо сейчас — до ${o.pickupTo} (осталось ${dur(sl.left)}).`, `Дәл қазір алып кетуге болады — ${o.pickupTo} дейін (${dur(sl.left)} қалды).`)];
    if (sl.kind === 'soon') return ['warn', L(`Выдача начнётся в ${o.pickupFrom}${sl.wait <= 180 ? ` — через ${dur(sl.wait)}` : ''}. Приходи к этому времени.`,
      `Беру уақыты — ${o.pickupFrom}${sl.wait <= 180 ? `, ${dur(sl.wait)} кейін басталады` : ''}. Осы уақытқа кел.`)];
    return ['bad', L(`Время выдачи закончилось в ${o.pickupTo}. Если не успел — сразу зайди в заведение, но пакет могут уже не сохранить.`,
      `Беру уақыты аяқталды (${o.pickupTo} дейін еді). Үлгермесең — мекемеге бірден бар, бірақ пакет сақталмауы мүмкін.`)];
  }

  function openMyBooking(id) {
    const b = Store.myBookings().find((x) => x.id === id);
    if (!b) return;
    myOpen = id;
    const live = Store.offer(b.offerId);
    const o = b.offer || live;                       // снимок пакета на момент брони
    const v = Store.venue(b.venueId) || b.venue || { name: L('Заведение', 'Мекеме'), address: '' };
    const cat = o && CATEGORIES[o.category];
    const desc = (live && live.description) || (o && o.description) || '';
    const [label, cls] = STATUS[b.status] || [b.status, 'pill--muted'];
    const [tone, note] = myStatusNote(b, o);
    const p = v.id ? Maps.pointOf(v) : null;
    const route = p && !p.approx
      ? `<a class="btn btn--light btn--block" target="_blank" rel="noopener" href="${routeUrl(p)}">${icon('arrow')}${L('Как добраться в 2ГИС', '2ГИС-те жол табу')}</a>` : '';
    const q = b.qty || 1;
    const saved = o && o.oldPrice ? Math.max(0, (o.oldPrice - o.price) * q - (b.fee || 0)) : 0;
    const active = b.status === 'booked';

    sheetBody.innerHTML = `
      <button class="sheet__close" type="button" data-close aria-label="${L('Закрыть', 'Жабу')}">×</button>
      <div class="mybk__head">
        <div>
          <p class="hint">${L(`Бронь от ${clock(b.createdAt)}`, `Бронь уақыты: ${clock(b.createdAt)}`)}</p>
          <h2 style="padding:0">${esc(v.name)}</h2>
        </div>
        <span class="pill ${cls}">${label}</span>
      </div>
      <div class="code${active ? '' : ' code--past'}">${b.code}</div>
      <p class="mybk__note mybk__note--${tone}">${note}</p>
      <div class="kv">
        <div><span>${L('Когда', 'Қашан')}</span><b>${L('сегодня', 'бүгін')} ${o ? `${o.pickupFrom}–${o.pickupTo}` : '—'}</b></div>
        <div><span>${L('Адрес', 'Мекенжай')}</span><b>${esc(v.address || '—')}</b></div>
        ${cat ? `<div><span>${L('Что внутри', 'Ішінде не бар')}</span><b>${cat.emoji} ${offerName({ ...o, title: (live && live.title) || o.title })}${desc ? ': ' + esc(desc) : ''}</b></div>` : ''}
        ${q > 1 ? `<div><span>${L('Пакетов', 'Пакет саны')}</span><b>${q}</b></div>` : ''}
        ${b.name ? `<div><span>${L('На имя', 'Кімнің атына')}</span><b>${esc(b.name)}${b.phone ? `, ${esc(b.phone)}` : ''}</b></div>` : ''}
      </div>
      ${o ? `<div class="kv">
        <div><span>${active ? L('Оплатить на кассе', 'Кассада төлеу') : L('Цена пакета', 'Пакет бағасы')}</span><b>${fmt(o.price * q)}${active ? L(' по Kaspi QR', ' Kaspi QR арқылы') : ''}</b></div>
        <div><span>${L('Сбор сервиса', 'Сервистік алым')}</span><b>${feeHTML(b.fee || 0, true)}</b></div>
        ${o.oldPrice ? `<div><span>${L('Обычная цена', 'Әдеттегі баға')}</span><b><s>${fmt(o.oldPrice * q)}</s></b></div>` : ''}
        ${saved ? `<div><span>${L('Твоя экономия', 'Сенің үнемің')}</span><b class="mybk__save">${fmt(saved)}</b></div>` : ''}
      </div>` : ''}
      ${active ? `<ol class="mybk__steps">
        <li>${L(`Приходи в заведение ${o ? `с ${o.pickupFrom} до ${o.pickupTo}` : 'в указанное время'}.`,
          `Мекемеге ${o ? `${o.pickupFrom}–${o.pickupTo} аралығында` : 'көрсетілген уақытта'} кел.`)}</li>
        <li>${L(`Покажи на кассе код <b>${b.code}</b> или назови его.`, `Кассада <b>${b.code}</b> кодын көрсет немесе айт.`)}</li>
        <li>${L('Оплати пакет по Kaspi QR заведения и забирай.', 'Пакетті мекеменің Kaspi QR арқылы төлеп, алып кет.')}</li>
      </ol>
      <p class="hint">${L('Состав — сюрприз: при аллергии спроси на кассе до оплаты. Не успеваешь — отмени бронь, отмена неявкой не считается.',
        'Құрамы — тосынсый: аллергияң болса, төлемес бұрын кассадан сұра. Үлгермесең — броньды болдырма, бас тарту келмеу болып саналмайды.')}</p>` : ''}
      ${route}
      ${active ? `<button class="btn btn--danger btn--block" type="button" data-cancel="${b.id}">${L('Отменить бронь', 'Броньды болдырмау')}</button>` : ''}
      <button class="btn btn--block" type="button" data-close>${L('Закрыть', 'Жабу')}</button>
    `;
    if (!sheet.open) sheet.showModal();
  }

  // ===== Карта =====
  let map = null;
  let markers = [];
  let meMarker = null;
  let selectedVenue = null;
  let leaflet = null;   // библиотека карты (Maps.load отдаёт её; имя L уже занято переводом)

  async function openMap() {
    if (!map) {
      $('#map-note').textContent = L('Загружаем карту…', 'Карта жүктеліп жатыр…');
      try {
        leaflet = await Maps.load();
      } catch (e) {
        $('#map-note').textContent = L('Не удалось загрузить карту. Проверь интернет и открой вкладку ещё раз.', 'Картаны жүктеу мүмкін болмады. Интернетті тексеріп, қойындыны қайта аш.');
        return;
      }
      map = Maps.create($('#map'));
      renderMap(true);
    }
    setTimeout(() => map.invalidateSize(), 0);
  }

  function renderMap(fit) {
    if (!map) return;
    const LF = leaflet;
    markers.forEach((m) => m.remove());
    markers = [];
    const pts = [];
    let noPoint = 0;
    let approx = 0;
    Store.venues().forEach((v) => {
      const p = Maps.pointOf(v);
      if (!p) { noPoint += 1; return; }
      if (p.approx) approx += 1;
      const { left } = venueStats(v);
      const cls = `bpin${left ? '' : ' is-empty'}${p.approx ? ' is-approx' : ''}${selectedVenue === v.id ? ' is-active' : ''}`;
      const m = LF.marker([p.lat, p.lng], {
        title: v.name,
        icon: LF.divIcon({ className: '', html: `<div class="${cls}"><svg viewBox="0 0 76 77" aria-hidden="true"><use href="#bbm-bag"/></svg><span>${left}</span></div>`, iconSize: [40, 46], iconAnchor: [20, 44] }),
      }).addTo(map).on('click', () => selectVenue(v.id));
      markers.push(m);
      pts.push([p.lat, p.lng]);
    });
    if (fit && pts.length) map.fitBounds(pts, { padding: [50, 50], maxZoom: 15 });

    const notes = [];
    if (approx) notes.push(L('Точки с пунктиром — примерное место (центр микрорайона), точный адрес в карточке.', 'Пунктирлі нүктелер — шамамен орын (шағын аудан орталығы), нақты мекенжай карточкада.'));
    if (noPoint) notes.push(L(`${noPoint} ${plural(noPoint, ['заведение', 'заведения', 'заведений'])} пока без точки на карте — смотри список на вкладке «Пакеты».`,
      `${noPoint} мекеме әзірге картада белгіленбеген — тізімді «Пакеттер» қойындысынан қара.`));
    if (!Store.venues().length) notes.push(L('Скоро здесь появятся заведения.', 'Жақында мұнда мекемелер пайда болады.'));
    $('#map-note').textContent = notes.join(' ');
    renderMapCard();
  }

  function selectVenue(id) {
    selectedVenue = id;
    renderMap(false);
    const p = Maps.pointOf(Store.venue(id) || {});
    if (map && p) map.flyTo([p.lat, p.lng], Math.max(map.getZoom(), 15), { duration: .8 });
    $('#map-card').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function renderMapCard() {
    const v = selectedVenue && Store.venue(selectedVenue);
    if (!v) { $('#map-card').innerHTML = ''; return; }
    const { offers } = venueStats(v);
    const p = Maps.pointOf(v);
    const route = p && !p.approx
      ? `<a class="btn btn--light btn--block" target="_blank" rel="noopener" href="${routeUrl(p)}">${icon('arrow')}${L('Как добраться в 2ГИС', '2ГИС-те жол табу')}</a>` : '';
    $('#map-card').innerHTML = venueItemHTML(v, false)
      + `<button type="button" class="btn btn--block vt-open" data-vt="${esc(v.id)}">${icon('bag')}${L('Открыть витрину', 'Витринаны ашу')}</button>`
      + (offers.length ? offers.map((o) => offerHTML(o)).join('') : emptyHTML('sleep', L('Сегодня пакетов нет. Загляни завтра!', 'Бүгін пакет жоқ. Ертең кіріп көр!')))
      + route + tgHTML(v);
  }

  $('#map-card').addEventListener('click', (e) => {
    const vt = e.target.closest('[data-vt]');
    if (vt) { openVenue(vt.dataset.vt); return; }
    const btn = e.target.closest('[data-offer]');
    if (btn) openOffer(btn.dataset.offer);
  });

  $('#map-me').addEventListener('click', () => {
    if (!map) return;
    if (!navigator.geolocation) { toast(L('Телефон не даёт определить место', 'Телефон орныңды анықтауға мүмкіндік бермейді')); return; }
    toast(L('Ищем тебя на карте…', 'Сені картадан іздеп жатырмыз…'));
    navigator.geolocation.getCurrentPosition((pos) => {
      const ll = [pos.coords.latitude, pos.coords.longitude];
      if (meMarker) meMarker.remove();
      meMarker = leaflet.marker(ll, {
        icon: leaflet.divIcon({ className: '', html: '<div class="me-dot"></div>', iconSize: [16, 16], iconAnchor: [8, 8] }),
        interactive: false,
      }).addTo(map);
      map.setView(ll, 15);
    }, () => toast(L('Не получилось определить место. Разреши доступ к геолокации', 'Орныңды анықтау мүмкін болмады. Геолокацияға рұқсат бер')), { enableHighAccuracy: true, timeout: 10000 });
  });

  // ===== Мой вклад =====
  // Забранные пакеты копятся на телефоне (сервер хранит брони только неделю).
  const IMPACT_KEY = `qalmasyn_impact_${Store.mode}`;
  const KG_PER_BOX = 1;      // в среднем ≈1 кг еды в пакете
  const CO2_PER_KG = 2.5;    // ≈2,5 кг CO₂ на 1 кг выброшенной еды
  const LEVELS = [
    [1, L('Первый пакет', 'Алғашқы пакет'), '🌱'],
    [5, L('Друг пекарен', 'Наубайханалар досы'), '🥐'],
    [10, L('Хранитель береке', 'Береке сақшысы'), '🌾'],
    [25, L('Герой Каспия', 'Каспий батыры'), '🌊'],
    [50, L('Легенда Актау', 'Ақтау аңызы'), '🏆'],
  ];

  function readImpact() {
    try { return JSON.parse(localStorage.getItem(IMPACT_KEY)) || {}; } catch (e) { return {}; }
  }

  function trackImpact() {
    const t = readImpact();
    let changed = false;
    Store.myBookings().forEach((b) => {
      if (b.status !== 'picked' || t[b.id]) return;
      const o = b.offer || Store.offer(b.offerId) || {};
      const q = b.qty || 1;
      const paid = (o.price || 0) * q + (b.fee || 0);
      t[b.id] = { at: b.pickedAt || Date.now(), n: q, saved: o.oldPrice ? Math.max(0, o.oldPrice * q - paid) : 0 };
      changed = true;
    });
    if (changed) {
      try { localStorage.setItem(IMPACT_KEY, JSON.stringify(t)); } catch (e) { /* нет места — не страшно */ }
    }
    return t;
  }

  // Дерево во «Вкладе»: каждый забранный пакет — новый листок. До 5 — росток, до 10 — саженец,
  // дальше — дерево с кроной; с 25 появляются помидоры, с 50 — птицы. Новые листья с прошлого раза «распускаются».
  const TREE_KEY = `bb_tree_seen_${Store.mode}`;
  let treeVisit = null; // текущий заход во вкладку «Вклад»
  const TOMATOES = [[-22, -20], [20, -26], [-36, 6], [34, 4], [-6, -36], [8, 10], [-20, 18], [24, 20], [-40, -8], [40, -12]];
  const LEAF = 'M0 0Q9-8 19 0Q9 8 0 0z';
  function treeSVG(n, seen) {
    const nw = (i) => (i >= seen ? ' is-new' : '');
    const k = (i) => `style="--k:${Math.max(0, i - seen)}"`;
    const leaf = (i, x, y, ang, sc = 1) =>
      `<g transform="translate(${x} ${y}) rotate(${ang}) scale(${sc})"><path class="bt-leaf${nw(i)}" ${k(i)} d="${LEAF}" fill="url(#bbm-leaf)"/></g>`;
    let art = '';
    if (!n) {
      art = `<ellipse cx="100" cy="146" rx="8" ry="5" fill="#8a5a32"/><ellipse cx="98" cy="144.5" rx="3" ry="1.6" fill="#c08a58"/>
        <path d="M100 142q-1-6 3-9" stroke="#5a8f3e" stroke-width="2.4" fill="none" stroke-linecap="round"/>
        <g transform="translate(103 133) rotate(-40) scale(.5)"><path d="${LEAF}" fill="url(#bbm-leaf)"/></g>`;
    } else if (n < 10) {
      const big = n >= 5;
      const top = big ? 88 : 116;
      art = `<path d="M100 147Q${big ? 95 : 98} ${(147 + top) / 2} 100 ${top}" stroke="#5a8f3e" stroke-width="${big ? 4.2 : 3}" fill="none" stroke-linecap="round"/>`;
      for (let i = 0; i < n; i += 1) {
        const last = i === n - 1;
        const y = last ? top + 1 : 141 - i * ((141 - top - 6) / Math.max(1, n - 1));
        const side = last ? (n % 2 ? -1 : 1) : (i % 2 ? 1 : -1);
        const sc = big ? 1.15 : 0.9;
        art += leaf(i, 100, y, last ? (side > 0 ? -70 : 250) : (side > 0 ? -28 : 208), sc);
      }
    } else {
      const s = 0.75 + (Math.min(n, 50) / 50) * 0.35;
      const tt = 147 - 52 * s;
      const cy = tt - 12 * s;
      const back = [[-30, 6, 24], [30, 6, 24], [0, -20, 30]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('');
      const front = [[-18, -4, 24], [18, -6, 26], [0, 12, 24], [-34, 14, 16], [34, 14, 16], [0, -24, 20]]
        .map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('');
      const dots = [];
      for (let i = 0, m = Math.min(n, 40); i < m; i += 1) {
        const r = 38 * Math.sqrt((i + 0.5) / 40);
        const a = i * 2.39996;
        dots.push(`<circle class="bt-dot${nw(i)}" ${k(i)} cx="${(r * Math.cos(a)).toFixed(1)}" cy="${(r * Math.sin(a) * 0.82 - 2).toFixed(1)}" r="3.4"/>`);
      }
      const toms = n >= 25 ? TOMATOES.slice(0, Math.min(10, Math.floor((n - 20) / 3))).map(([x, y], j) =>
        `<g transform="translate(${x} ${y})"><g class="bt-tom" style="--j:${j}"><circle r="5" fill="url(#bbm-tom)"/><path d="M-2.6-4.4l2.6 1.6 2.6-1.6" stroke="#2d6a33" stroke-width="1.6" fill="none" stroke-linecap="round"/></g></g>`).join('') : '';
      art = `<path d="M92 147Q97 ${tt + 30} 96 ${tt}H104Q103 ${tt + 30} 108 147z" fill="url(#bbm-trunk)"/>
        <path d="M99 ${tt + 18}q-9-4-13-12M101 ${tt + 12}q8-3 12-11" stroke="#7a4e2a" stroke-width="3" fill="none" stroke-linecap="round"/>
        <g transform="translate(100 ${cy.toFixed(1)}) scale(${s.toFixed(3)})">
          <g fill="url(#bbm-crown-back)">${back}</g><g fill="url(#bbm-crown)">${front}</g>
          <g fill="#b7e6a3" opacity=".9">${dots.join('')}</g>${toms}
        </g>`;
      if (n >= 50) {
        art += `<g class="bt-bird" fill="none" stroke="#e8efe9" stroke-width="2" stroke-linecap="round">
            <path d="M22 40q4-4 8 0q4-4 8 0"/><path d="M44 28q3-3 6 0q3-3 6 0"/></g>
          <g fill="#ffe08a"><path class="bt-spark" d="M152 92l2 5 5 2-5 2-2 5-2-5-5-2 5-2z"/><path class="bt-spark bt-spark--2" d="M44 92l1.5 4 4 1.5-4 1.5-1.5 4-1.5-4-4-1.5 4-1.5z"/></g>`;
      }
    }
    return `
      <svg class="bt${n > seen ? ' is-grow' : ''}" viewBox="0 0 200 170" aria-hidden="true">
        <circle cx="166" cy="40" r="15" fill="url(#bbm-sun)"/>
        <path d="M-10 172C20 140 60 124 120 130S180 122 210 120V172z" fill="#c4d99a"/>
        <path d="M10 172C40 152 70 144 100 146S170 140 210 138V172z" fill="#7fa36b"/>
        <g class="bt-tree">${n < 10 ? `<g transform="translate(100 147) scale(${n >= 5 ? 1.35 : 1.7}) translate(-100 -147)">${art}</g>` : art}</g>
      </svg>`;
  }

  function renderImpact() {
    const list = Object.values(trackImpact());
    const n = list.reduce((s, x) => s + (x.n || 1), 0);
    const saved = list.reduce((s, x) => s + (x.saved || 0), 0);
    const kg = n * KG_PER_BOX;
    const num = (x) => new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 }).format(x);
    const cur = [...LEVELS].reverse().find(([k]) => n >= k);
    const next = LEVELS.find(([k]) => n < k);
    const pct = next ? Math.round((n / next[0]) * 100) : 100;
    const toNext = next ? next[0] - n : 0;
    // Сколько листьев человек уже видел: запоминаем при входе во вкладку, чтобы «+N новых» не пропало
    // при обновлении данных; анимируем только листья, которых ещё не было на экране
    let stored = null;
    try { stored = localStorage.getItem(TREE_KEY); } catch (e) { /* без памяти — просто без «новых» листьев */ }
    stored = stored === null ? null : Number(stored) || 0;
    let base = stored;
    let shown = n;
    if (tabNow === 'impact') {
      if (!treeVisit) treeVisit = { base: stored, shown: null };
      base = treeVisit.base;
      shown = treeVisit.shown;
      treeVisit.shown = n;
      try { localStorage.setItem(TREE_KEY, String(n)); } catch (e) { /* ничего */ }
    }
    const seen = base === null ? 0 : Math.min(n, base);
    const fresh = base !== null && n > seen ? n - seen : 0;
    const svgSeen = shown === null ? seen : Math.min(n, shown);
    const hint = !n ? L('Здесь вырастет твоё дерево 🌱', 'Мұнда сенің ағашың өседі 🌱')
      : fresh ? L(`+${fresh} ${plural(fresh, ['новый листок', 'новых листка', 'новых листков'])} 🌿`, `+${fresh} жаңа жапырақ 🌿`)
      : L('Каждый пакет — новый листок 🌿', 'Әр пакет — жаңа жапырақ 🌿');

    $('#impact').innerHTML = `
      <div class="impact-hero">
        <div class="impact-hero__num">${n}</div>
        <div class="impact-hero__label">${n
          ? L(`${plural(n, ['пакет', 'пакета', 'пакетов'])} еды ты спас от мусора`, 'пакет тағамды қоқыстан құтқардың')
          : L('Забери первый пакет — и здесь появится твой вклад', 'Алғашқы пакетіңді алып кет — мұнда сенің үлесің көрінеді')}</div>
        <div class="impact-hero__hint${fresh ? ' is-fresh' : ''}${fresh && svgSeen < n ? ' is-pop' : ''}">${hint}</div>
        ${treeSVG(n, svgSeen)}
      </div>
      <div class="impact-stats">
        <div class="impact-stat"><b>≈${num(kg)} кг</b><span>${L('еды не выброшено', 'тағам лақтырылмады')}</span></div>
        <div class="impact-stat"><b>${fmt(saved)}</b><span>${L('сэкономлено', 'үнемделді')}</span></div>
        <div class="impact-stat"><b>≈${num(kg * CO2_PER_KG)} кг</b><span>${L('CO₂ не попало в воздух', 'CO₂ ауаға шықпады')}</span></div>
      </div>
      <div class="level">
        <div class="level__top">
          <span class="level__name">${cur ? `${cur[2]} ${cur[1]}` : L('🌱 Новичок', '🌱 Жаңадан бастаушы')}</span>
          <span class="level__next">${next
            ? L(`ещё ${toNext} ${plural(toNext, ['пакет', 'пакета', 'пакетов'])} до «${next[1]}»`, `«${next[1]}» деңгейіне дейін тағы ${toNext} пакет`)
            : L('высший уровень', 'ең жоғары деңгей')}</span>
        </div>
        <div class="level__bar"><i style="width:${pct}%"></i></div>
      </div>
      <div class="badges">${LEVELS.map(([k, name, e]) =>
        `<span class="badge-item${n >= k ? '' : ' is-locked'}">${e} ${name}</span>`).join('')}</div>
      ${n ? '' : `<button class="btn btn--block" type="button" data-go-list style="margin-top:16px">${L('Выбрать пакет', 'Пакет таңдау')}</button>`}
      <p class="impact-note">${L('Оценка: в пакете в среднем ≈1 кг еды, а 1 кг выброшенной еды — это ≈2,5 кг CO₂. Считаются пакеты, которые ты забрал. Данные хранятся только на этом телефоне.',
        'Бағалау: пакетте орта есеппен ≈1 кг тағам болады, ал лақтырылған 1 кг тағам — ≈2,5 кг CO₂. Тек сен алып кеткен пакеттер есептеледі. Деректер тек осы телефонда сақталады.')}</p>`;
  }

  $('#impact').addEventListener('click', (e) => {
    if (e.target.closest('[data-go-list]')) switchTab('list');
  });

  // ===== Вкладки =====
  const TABS = ['list', 'venues', 'map', 'my', 'impact'];
  let tabNow = 'list';
  function switchTab(tab, { push = true } = {}) {
    if (!TABS.includes(tab)) tab = 'list';
    const changed = tab !== tabNow;
    if (changed) treeVisit = null;
    tabNow = tab;
    $$('[data-tab]').forEach((b) => b.classList.toggle('is-active', b.dataset.tab === tab));
    $$('[data-view]').forEach((v) => { v.hidden = v.dataset.view !== tab; });
    window.scrollTo(0, 0);
    if (tab === 'map') openMap();
    if (tab === 'impact') renderImpact();
    if (changed) syncUrl(push);
    syncSide();
  }
  $$('[data-tab]').forEach((b) => b.addEventListener('click', () => switchTab(b.dataset.tab)));

  // Ссылкой можно поделиться: ?cat=coffee — категория, #venues — вкладка
  function syncUrl(push = false) {
    const u = new URL(location.href);
    if (state.category === 'all') u.searchParams.delete('cat'); else u.searchParams.set('cat', state.category);
    u.hash = tabNow === 'list' ? '' : tabNow;
    const url = u.href.replace(/#$/, '').replace(/([?&][a-z]+)=(?=&|#|$)/g, '$1');
    if (url === location.href) return;
    history[push ? 'pushState' : 'replaceState'](null, '', url);
  }
  function readUrl() {
    const cat = new URLSearchParams(location.search).get('cat') || 'all';
    const tab = location.hash.slice(1) || 'list';   // читаем до setCategory: она переписывает адрес
    switchTab(tab, { push: false });
    if (cat !== state.category) setCategory(cat);
  }
  window.addEventListener('popstate', readUrl);

  // ===== Боковое меню (компьютер) =====
  function syncSide() {
    const key = tabNow !== 'list' ? tabNow
      : state.pills.has('fav') ? 'fav' : state.category === 'all' ? 'list' : `cat:${state.category}`;
    $$('[data-side]').forEach((b) => b.classList.toggle('is-active', b.dataset.side === key));
  }
  function goOffers() {
    const head = $('#offers').previousElementSibling;
    const top = head.getBoundingClientRect().top + window.scrollY - $('.topbar').getBoundingClientRect().bottom - 12;
    window.scrollTo({ top, behavior: 'smooth' });
  }
  $('.side').addEventListener('click', (e) => {
    const b = e.target.closest('[data-side]');
    if (!b) return;
    const key = b.dataset.side;
    if (key === 'list' || key.startsWith('cat:')) {
      if (state.pills.has('fav')) setPill('fav', false);
      setCategory(key === 'list' ? 'all' : key.slice(4));
      switchTab('list');
      if (key !== 'list') goOffers();
    } else if (key === 'fav') {
      switchTab('list');
      if (!state.pills.has('fav')) setPill('fav', true);
      goOffers();
    } else {
      switchTab(key);
    }
    syncSide();
  });
  document.addEventListener('click', (e) => {
    if (!e.target.closest('[data-go-offers]')) return;
    switchTab('list');
    goOffers();
  });
  // Боковое меню прилипает под шапкой: её высота разная в демо и в рабочем режиме
  const setHdr = () => document.body.style.setProperty('--hdr-h', `${Math.round($('.topbar').getBoundingClientRect().bottom)}px`);
  window.addEventListener('resize', setHdr);

  // «Вопросы и ответы» в подвале — на вкладке «Пакеты»
  document.addEventListener('click', (e) => {
    if (!e.target.closest('[data-go-help]')) return;
    e.preventDefault();
    switchTab('list');
    $('#help').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  // ===== Обновления из панели заведения (в другой вкладке) =====
  function statusMap() {
    return Object.fromEntries(Store.myBookings().map((b) => [b.id, b.status]));
  }

  Store.subscribe(() => {
    const now = statusMap();
    const justPicked = Object.keys(now).some((id) => now[id] === 'picked' && lastStatuses[id] === 'booked');
    if (justPicked) toast(L('Пакет выдан. Приятного аппетита! 🥐', 'Пакет берілді. Ас болсын! 🥐'));
    lastStatuses = now;
    renderList();
    renderMy();
    renderImpact();
    renderMap(false);
  });

  // Отсчёт «через 40 мин» и переход между часами — раз в минуту
  setInterval(() => { if (!document.hidden) renderList(); }, 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) renderList(); });

  function openVenueFromUrl() {
    const u = new URL(location.href);
    const id = u.searchParams.get('venue');
    if (!id) return;
    u.searchParams.delete('venue');
    history.replaceState(null, '', u.href.replace(/([?&][a-z]+)=(?=&|#|$)/g, '$1'));
    const v = Store.venue(id);
    if (!v) { toast(L('Заведение не найдено — посмотри другие пакеты', 'Мекеме табылмады — басқа пакеттерді қара')); return; }
    $('#search').value = v.name;
    state.search = norm(v.name);
    switchTab('list', { push: false });
    renderList();
    showResults();
    openVenue(v.id);       // поверх списка — витрина заведения
  }

  // ===== Старт =====
  if (Store.mode === 'live') document.body.classList.add('is-live');
  readUrl();
  setHdr();
  syncSide();
  $('#offers').innerHTML = emptyHTML('load', L('Загружаем пакеты…', 'Пакеттер жүктеліп жатыр…'));
  Store.start('buyer')
    .then(() => {
      lastStatuses = statusMap(); renderList(); renderMy(); renderImpact(); openVenueFromUrl();
      const bot = Store.CONFIG.telegramBot;
      if (bot) { $('#hdr-tg').href = `https://t.me/${encodeURIComponent(bot)}?start=all`; $('#hdr-tg').hidden = false; }
      setHdr();
    })
    .catch(() => {
      $('#offers').innerHTML = emptyHTML('error', L('Не удалось загрузить пакеты.<br>Проверь интернет и обнови страницу.', 'Пакеттерді жүктеу мүмкін болмады.<br>Интернетті тексеріп, бетті жаңарт.'));
    });
})();
