// Витрина заведения — общий рисунок для покупателя (app/index.html) и предпросмотра в кабинете (partner.html).
// Нарисованный фасад: вывеска, полосатый навес, окно, дверь с табличкой, а на полке — пакеты с ценами.
// Заведение может само выбрать цвет навеса, фото в окне и короткую надпись на стекле (раздел «Моя витрина»).
// Всё на CSS и SVG, без 3D-библиотек. Стили — vitrina.css.
(function () {
  const { esc, fmt, discount } = UI;
  // Перевод берём сразу: Leaflet (карта) при загрузке тоже называет себя window.L
  const L = window.L || ((ru) => ru);

  // Цвета навеса на выбор (ключ хранится в базе: venues.vt_color)
  const COLORS = {
    orange: { hex: '#e39a45', name: L('Оранжевый', 'Қызғылт сары') },
    red: { hex: '#e65c3a', name: L('Красный', 'Қызыл') },
    pink: { hex: '#ee8aa2', name: L('Розовый', 'Қызғылт') },
    purple: { hex: '#8a64b0', name: L('Сиреневый', 'Күлгін') },
    blue: { hex: '#3f82b8', name: L('Синий', 'Көк') },
    green: { hex: '#4c9a52', name: L('Зелёный', 'Жасыл') },
    yellow: { hex: '#e3b236', name: L('Жёлтый', 'Сары') },
    brown: { hex: '#8a5a3c', name: L('Коричневый', 'Қоңыр') },
  };
  // По умолчанию — цвет и рисунки в окне по типу заведения
  const TYPE_STYLE = {
    'Пекарня': { color: 'orange', decor: ['bakery', 'all', 'bakery'] },
    'Кофейня': { color: 'brown', decor: ['coffee', 'sweets', 'coffee'] },
    'Кондитерская': { color: 'pink', decor: ['sweets', 'coffee', 'sweets'] },
    'Кафе / столовая': { color: 'green', decor: ['meals', 'all', 'meals'] },
    'Кулинария': { color: 'green', decor: ['meals', 'bakery', 'meals'] },
  };
  const OTHER = { color: 'red', decor: ['all', 'bakery', 'coffee'] };
  const MAX = 4;          // пакетов на полке; остальные — «+N»
  const SLOGAN_MAX = 25;  // надпись на стекле

  // длинное название — буквы на вывеске помельче, чтобы влезло целиком
  const signSize = (name) => { const n = String(name || '').length; return n > 20 ? ' vt__sign--s' : n > 13 ? ' vt__sign--m' : ''; };
  const typeColor = (v) => (TYPE_STYLE[v.type] || OTHER).color;
  const colorKey = (v) => (COLORS[v.vtColor] ? v.vtColor : typeColor(v));

  const SYMBOL = `
    <svg class="vt__defs" width="0" height="0" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="vt-front" x1="0" x2="1"><stop offset="0" stop-color="#fbdcb0"/><stop offset=".55" stop-color="#f1c48c"/><stop offset="1" stop-color="#dba567"/></linearGradient>
        <linearGradient id="vt-side" x1="0" x2="1"><stop offset="0" stop-color="#c88f50"/><stop offset="1" stop-color="#a87138"/></linearGradient>
        <linearGradient id="vt-fold" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#f3c88e"/><stop offset="1" stop-color="#d29a59"/></linearGradient>
        <symbol id="vt-bag" viewBox="0 0 76 77">
          <path d="M56 18l9-4 4 56-9 6z" fill="url(#vt-side)" stroke="#7c4e20" stroke-opacity=".35" stroke-linejoin="round"/>
          <path d="M9 18h47l4 58H5z" fill="url(#vt-front)" stroke="#a06a30" stroke-opacity=".35" stroke-linejoin="round"/>
          <path d="M15 18l.6 40-8 13" fill="none" stroke="#b47a3b" stroke-width="1.6" stroke-linecap="round" opacity=".4"/>
          <path d="M7 10h51v8H7a4 4 0 0 1 0-8z" fill="url(#vt-fold)" stroke="#a06a30" stroke-opacity=".35"/>
          <path d="M58 10l9-4v8l-9 4z" fill="#b97e40"/>
          <path d="M10 12.5h40" stroke="#fff" stroke-width="1.3" stroke-linecap="round" opacity=".55"/>
          <path d="M27 33c0-6 4.2-9.4 9.8-9-.4 6-4.2 9.4-9.8 9z" fill="#4c9a52"/>
        </symbol>
      </defs>
    </svg>`;

  // Пакет на полке. item: { id, name, price, off, left, out, from }
  function bagHTML(item, i) {
    const tag = item.id ? 'button' : 'span';
    return `
      <${tag}${item.id ? ` type="button" data-offer="${esc(item.id)}"` : ''} class="vt__bag${item.out ? ' is-out' : ''}" style="--i:${i}"
        aria-label="${esc(item.name)}, ${fmt(item.price)}${item.out ? `, ${L('разобрали', 'таусылды')}` : ''}">
        <svg class="vt__bagart" viewBox="0 0 76 77" aria-hidden="true"><use href="#vt-bag"/></svg>
        ${item.out ? '' : `<span class="vt__off">−${item.off}%</span>`}
        ${!item.out && item.left > 1 ? `<span class="vt__left">×${item.left}</span>` : ''}
        <span class="vt__price">${item.out ? L('Разобрали', 'Таусылды') : fmt(item.price)}</span>
        <span class="vt__time">${esc(item.from)}</span>
      </${tag}>`;
  }

  // Пакет заведения → пакет на полке. kind: 'now' | 'soon' | 'ended' (время выдачи)
  function itemOf(o, kind) {
    const left = Store.available(o);
    return {
      id: o.id, name: o.title || (Store.CATEGORIES[o.category] || {}).label || '',
      price: Store.buyerPrice(o), off: discount(o), left, out: !left || kind === 'ended', from: o.pickupFrom, kind,
    };
  }
  // Пример для предпросмотра в кабинете, пока пакетов нет
  const SAMPLE = [
    { id: '', name: '', price: 1200, off: 60, left: 3, out: false, from: '20:00', kind: 'soon' },
    { id: '', name: '', price: 1500, off: 55, left: 1, out: false, from: '20:00', kind: 'soon' },
  ];

  // v — заведение; offers — его пакеты; opts.kindOf(o) — время выдачи; opts.still — без анимации (предпросмотр);
  // opts.sample — показать пример пакетов, если своих нет
  function sceneHTML(v, offers, opts = {}) {
    const st = TYPE_STYLE[v.type] || OTHER;
    let items = offers.map((o) => itemOf(o, opts.kindOf ? opts.kindOf(o) : 'soon'));
    if (!items.length && opts.sample) items = SAMPLE;
    const live = items.filter((it) => !it.out);
    const isNow = live.some((it) => it.kind === 'now');
    const from = live.map((it) => it.from).sort()[0];
    const sign = isNow ? L('Выдача сейчас', 'Қазір беріледі')
      : from ? L(`Выдача с ${from}`, `${from} бастап`) : L('Сегодня пусто', 'Бүгін бос');
    const shown = items.slice(0, items.length > MAX ? MAX - 1 : MAX);
    const more = items.length - shown.length;
    const photo = Store.photoUrl(v.vtPhoto) || Store.photoUrl(v.photo);
    const logoPic = Store.photoUrl(v.photo);
    const slogan = String(v.vtSlogan || '').trim();
    return `
      <div class="vt${isNow ? ' is-now' : ''}${opts.still ? ' vt--still' : ''}" style="--aw:${COLORS[colorKey(v)].hex}">
        ${SYMBOL}
        <div class="vt__sky vt__layer" style="--d:-5"></div>
        <div class="vt__ground"></div>
        <div class="vt__street">
          <div class="vt__layer" style="--d:5">
            <div class="vt__shop">
              <span class="vt__side"></span>
              <div class="vt__sign${signSize(v.name)}"><span class="vt__logo">${logoPic ? `<img src="${esc(logoPic)}" alt="">` : esc(v.emoji || '🛍️')}</span><b>${esc(v.name)}</b></div>
              <div class="vt__awning"></div>
              <div class="vt__window${slogan ? ' has-slogan' : ''}">
                ${photo ? `<img class="vt__photo" src="${esc(photo)}" alt="">`
                  : `<span class="vt__decor">${st.decor.map((c) => `<img src="img/cats/${c}.svg?v=4" alt="">`).join('')}</span>`}
                ${slogan ? `<span class="vt__glass">${esc(slogan)}</span>` : ''}
              </div>
              <div class="vt__door"><span class="vt__open">${sign}</span></div>
            </div>
          </div>
          <div class="vt__layer" style="--d:12">
            <div class="vt__shelf">
              <div class="vt__bags">
                ${shown.map(bagHTML).join('')}
                ${more > 0 ? `<button type="button" class="vt__more" data-vt-list style="--i:${shown.length}">+${more}</button>` : ''}
                ${items.length ? '' : `<span class="vt__empty">${L('Сегодня пакетов нет — загляни завтра', 'Бүгін пакет жоқ — ертең кіріп көр')}</span>`}
              </div>
              <div class="vt__board"></div>
            </div>
          </div>
        </div>
      </div>`;
  }

  window.Vitrina = { COLORS, SLOGAN_MAX, typeColor, colorKey, sceneHTML };
})();
