// ===== Настройки =====
const CONFIG = {
  // Номер WhatsApp, куда будут приходить заявки: 11 цифр без "+", например "77011234567".
  // Пока пусто — заявки сохраняются только в этом браузере (смотри README).
  whatsapp: '',
};

// Демо-пакеты (условные заведения и цены). price — итоговая цена для покупателя (цена заведения + сбор 200 ₸)
const BOXES = [
  { place: { ru: 'Пекарня в 14 мкр', kk: '14 ш/а наубайханасы' },
    category: { ru: 'Выпечка', kk: 'Тоқаштар' },
    type: 'bakery', rating: 4.8, oldPrice: 3500, price: 1400, pickup: '20:30–21:00', left: 3, emoji: '🥐' },
  { place: { ru: 'Кулинария в 5 мкр', kk: '5 ш/а аспаздық дүкені' },
    category: { ru: 'Готовый ужин', kk: 'Дайын кешкі ас' },
    type: 'meals', rating: 4.7, oldPrice: 5000, price: 2100, pickup: '20:00–20:45', left: 4, emoji: '🍱' },
  { place: { ru: 'Кондитерская в 7 мкр', kk: '7 ш/а кондитер дүкені' },
    category: { ru: 'Торты и пирожные', kk: 'Торт пен пирожныйлар' },
    type: 'sweets', rating: 4.9, oldPrice: 6000, price: 2400, pickup: '20:30–21:00', left: 2, emoji: '🍰' },
  { place: { ru: 'Пекарня в 3 мкр', kk: '3 ш/а наубайханасы' },
    category: { ru: 'Хлеб и лепёшки', kk: 'Нан мен күлше' },
    type: 'bakery', rating: 4.5, oldPrice: 2400, price: 1000, pickup: '19:30–20:00', left: 1, emoji: '🍞' },
  { place: { ru: 'Кофейня у набережной', kk: 'Жағалаудағы кофехана' },
    category: { ru: 'Десерты и сэндвичи', kk: 'Десерттер мен сэндвичтер' },
    type: 'sweets', rating: 4.6, oldPrice: 4000, price: 1700, pickup: '21:00–21:30', left: 2, emoji: '🧁' },
  { place: { ru: 'Кафе в 12 мкр', kk: '12 ш/а кафесі' },
    category: { ru: 'Обед из остатков меню', kk: 'Мәзірден қалған түскі ас' },
    type: 'meals', rating: 4.4, oldPrice: 4500, price: 1900, pickup: '21:30–22:00', left: 0, emoji: '🍲' },
];

// Заголовки заявок — всегда на русском, чтобы вам было удобно читать
const LEAD_TITLES = {
  waitlist: 'Bereke Box: хочу пакет',
  partner: 'Bereke Box: заявка от заведения',
  booking: 'Bereke Box: бронь (демо)',
};

// ===== Язык =====
const LANGS = ['ru', 'kk'];
let lang = detectLang();

function detectLang() {
  const fromUrl = new URLSearchParams(location.search).get('lang');
  if (LANGS.includes(fromUrl)) return fromUrl;
  const saved = localStorage.getItem('qalmasyn_lang');
  if (LANGS.includes(saved)) return saved;
  return (navigator.language || '').toLowerCase().startsWith('kk') ? 'kk' : 'ru';
}

// t('card.left', { n: 3 }) → «Осталось 3» / «3 қалды»
function t(key, vars = {}) {
  const entry = I18N[key];
  if (!entry) { console.warn('Нет перевода:', key); return key; }
  const text = entry[lang] ?? entry.ru;
  return text.replace(/\{(\w+)\}/g, (_, name) => vars[name] ?? '');
}

function applyTranslations(root = document) {
  root.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
  root.querySelectorAll('[data-i18n-html]').forEach((el) => { el.innerHTML = t(el.dataset.i18nHtml); });
  root.querySelectorAll('[data-i18n-ph]').forEach((el) => { el.placeholder = t(el.dataset.i18nPh); });
  root.querySelectorAll('[data-i18n-aria]').forEach((el) => el.setAttribute('aria-label', t(el.dataset.i18nAria)));
}

function setLang(next) {
  lang = next;
  localStorage.setItem('qalmasyn_lang', lang);
  document.documentElement.lang = lang;
  const url = new URL(location.href);
  if (url.searchParams.has('lang')) { // чтобы ссылка ?lang=… не спорила с выбором
    url.searchParams.set('lang', lang);
    history.replaceState(null, '', url);
  }
  document.title = t('meta.title');
  document.querySelector('meta[name="description"]').content = t('meta.description');
  document.querySelectorAll('[data-lang]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lang === lang)));

  applyTranslations();
  renderCards();
  renderPhone();
  if (dialog.open && bookedIndex !== null) fillBooking(BOXES[bookedIndex]);
}

document.querySelectorAll('[data-lang]').forEach((btn) => {
  btn.addEventListener('click', () => setLang(btn.dataset.lang));
});

// ===== Утилиты =====
const fmt = (n) => new Intl.NumberFormat('ru-RU').format(n) + ' ₸';
const discount = (b) => Math.round((1 - b.price / b.oldPrice) * 100);
const leftLabel = (b) => (b.left > 0 ? t('card.left', { n: b.left }) : t('card.soldout'));

// ===== Карточки =====
function cardHTML(b, i) {
  const soldOut = b.left === 0;
  return `
    <article class="card${soldOut ? ' is-soldout' : ''}">
      <div class="card__img">
        <span class="card__discount">−${discount(b)}%</span>
        <span class="card__left">${leftLabel(b)}</span>
        ${b.emoji}
      </div>
      <div class="card__body">
        <div class="card__place">${b.place[lang]}</div>
        <div class="card__meta">${b.category[lang]} · ★ ${b.rating}</div>
        <div class="card__meta">${t('card.pickup', { time: b.pickup })}</div>
        <div class="card__bottom">
          <span class="price">${fmt(b.price)}<s>${fmt(b.oldPrice)}</s></span>
          <button class="btn btn--small" data-book="${i}" ${soldOut ? 'disabled' : ''}>
            ${soldOut ? t('card.none') : t('card.book')}
          </button>
        </div>
      </div>
    </article>`;
}

function miniHTML(b) {
  return `
    <div class="mini">
      <div class="mini__emoji">${b.emoji}</div>
      <div class="mini__body">
        <div class="mini__title">${b.place[lang]}</div>
        <div class="mini__meta">${b.pickup} · ${leftLabel(b)}</div>
      </div>
      <div class="mini__price">${fmt(b.price)}</div>
    </div>`;
}

const cardsEl = document.getElementById('cards');
let currentFilter = 'all';

function renderCards() {
  cardsEl.innerHTML = BOXES
    .map((b, i) => (currentFilter === 'all' || b.type === currentFilter ? cardHTML(b, i) : ''))
    .join('');
}

function renderPhone() {
  document.getElementById('phone-list').innerHTML = BOXES.slice(0, 5).map(miniHTML).join('');
}

document.querySelectorAll('.chip').forEach((chip) => {
  chip.addEventListener('click', () => {
    document.querySelectorAll('.chip').forEach((c) => c.classList.remove('is-active'));
    chip.classList.add('is-active');
    currentFilter = chip.dataset.filter;
    renderCards();
  });
});

// ===== Окно бронирования (демо) =====
const dialog = document.getElementById('book-dialog');
const bookingFormHTML = dialog.querySelector('form').innerHTML;
let bookedIndex = null;

function fillBooking(b) {
  const form = dialog.querySelector('form');
  const title = form.querySelector('#book-title');
  if (!title) return; // форма уже отправлена
  title.textContent = `${b.emoji} ${b.place[lang]}`;
  form.querySelector('#book-meta').textContent =
    t('book.meta', { category: b.category[lang], price: fmt(b.price), time: b.pickup });
  // в заявку — всегда по-русски
  form.querySelector('#book-box').value = `${b.place.ru} (${b.category.ru}, ${fmt(b.price)})`;
}

cardsEl.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-book]');
  if (!btn) return;
  bookedIndex = Number(btn.dataset.book);

  const form = dialog.querySelector('form');
  form.innerHTML = bookingFormHTML; // сброс после предыдущей отправки
  applyTranslations(form);
  fillBooking(BOXES[bookedIndex]);
  dialog.showModal();
});

dialog.addEventListener('click', (e) => {
  // закрыть по крестику или по клику на фон
  if (e.target.closest('[data-close]') || e.target === dialog) dialog.close();
});

// ===== Формы и заявки =====
function normalizePhone(value) {
  let d = value.replace(/\D/g, '');
  if (d.length === 11 && d.startsWith('8')) d = '7' + d.slice(1);
  if (d.length === 10) d = '7' + d;
  return d.length === 11 && d.startsWith('7') ? '+' + d : null;
}

function validate(form) {
  let ok = true;
  form.querySelectorAll('input[required]').forEach((input) => {
    let valid = input.value.trim() !== '';
    if (valid && input.type === 'tel') valid = normalizePhone(input.value) !== null;
    input.classList.toggle('is-invalid', !valid);
    if (!valid && ok) { input.focus(); ok = false; }
  });
  return ok;
}

// Возвращает [имя поля, подпись по-русски, значение]
function collect(form) {
  const rows = [];
  form.querySelectorAll('[name]').forEach((el) => {
    const value = el.type === 'tel' ? normalizePhone(el.value) : el.value.trim();
    if (!value) return;
    const key = el.closest('.field')?.querySelector('label')?.dataset.i18n || 'field.box';
    rows.push([el.name, I18N[key].ru, value]);
  });
  rows.push(['lang', 'Язык', lang === 'kk' ? 'қазақша' : 'русский']);
  return rows;
}

function saveLead(type, rows) {
  const leads = JSON.parse(localStorage.getItem('qalmasyn_leads') || '[]');
  leads.push({ type, at: new Date().toISOString(), ...Object.fromEntries(rows.map(([k, , v]) => [k, v])) });
  localStorage.setItem('qalmasyn_leads', JSON.stringify(leads));
}

function sendToWhatsApp(type, rows) {
  if (!CONFIG.whatsapp) return;
  const text = [LEAD_TITLES[type], ...rows.map(([, label, v]) => `${label}: ${v}`)].join('\n');
  window.open(`https://wa.me/${CONFIG.whatsapp}?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
}

const SUCCESS_ICONS = { waitlist: '🎉', partner: '🤝', booking: '🎉' };

document.addEventListener('submit', (e) => {
  const form = e.target.closest('form[data-lead]');
  if (!form) return;
  e.preventDefault();
  if (!validate(form)) return;

  const type = form.dataset.lead;
  const rows = collect(form);
  saveLead(type, rows);
  sendToWhatsApp(type, rows);

  // data-i18n — чтобы сообщение тоже переключалось при смене языка
  form.innerHTML = `
    <div class="form__success">
      <div class="big">${SUCCESS_ICONS[type]}</div>
      <h3 data-i18n="success.${type}.title"></h3>
      <p data-i18n="success.${type}.text"></p>
    </div>`;
  applyTranslations(form);
});

document.addEventListener('input', (e) => {
  if (e.target.classList.contains('is-invalid')) e.target.classList.remove('is-invalid');
});

// ===== Старт =====
document.getElementById('year').textContent = new Date().getFullYear();
setLang(lang);

// Посмотреть заявки, сохранённые в этом браузере: в консоли набрать qalmasynLeads()
window.qalmasynLeads = () => console.table(JSON.parse(localStorage.getItem('qalmasyn_leads') || '[]'));
