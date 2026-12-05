// Язык сайта: русский (ru) или казахский (kk).
// Выбор хранится в памяти браузера (тот же ключ, что на лендинге) и меняется кнопками РУ / ҚАЗ.
//
// Как переводить:
//  • в HTML — атрибут с казахским текстом рядом с русским:
//      <span data-kk="Пакеттер">Пакеты</span>
//      <input placeholder="Найти" data-kk-placeholder="Іздеу">
//    (также data-kk-aria-label, data-kk-title, data-kk-content для <meta>, data-kk-alt)
//    data-kk ставим только на элемент, внутри которого один текст (без иконок, которые рисует JS).
//    Подключение: <script src="lang.js"> в <head>, а в конце <body> перед остальными скриптами —
//    <script>applyLang()</script>, чтобы казахский текст появился до того, как JS начнёт рисовать.
//  • в JS — L('по-русски', 'қазақша'), например: L('Отменить бронь', 'Броньды болдырмау')
(function () {
  const KEY = 'qalmasyn_lang';
  const fromUrl = new URLSearchParams(location.search).get('lang');
  let saved = null;
  try { saved = localStorage.getItem(KEY); } catch (e) { /* приватный режим */ }
  let lang = fromUrl || saved || ((navigator.language || '').toLowerCase().startsWith('kk') ? 'kk' : 'ru');
  if (lang !== 'kk') lang = 'ru';
  if (fromUrl) { try { localStorage.setItem(KEY, lang); } catch (e) { /* ничего */ } }

  document.documentElement.lang = lang;
  window.LANG = lang;
  window.L = (ru, kk) => (lang === 'kk' && kk != null ? kk : ru);

  const ATTRS = ['placeholder', 'aria-label', 'title', 'content', 'alt'];
  let appliedOnce = false;
  function applyLang(root = document) {
    if (root === document) { if (appliedOnce) return; appliedOnce = true; }
    if (lang !== 'kk') return;
    root.querySelectorAll('[data-kk]').forEach((el) => { el.innerHTML = el.getAttribute('data-kk'); });
    ATTRS.forEach((a) => root.querySelectorAll(`[data-kk-${a}]`).forEach((el) => el.setAttribute(a, el.getAttribute(`data-kk-${a}`))));
  }
  window.applyLang = applyLang;

  function setLang(next) {
    if (next === lang) return;
    try { localStorage.setItem(KEY, next); } catch (e) { /* ничего */ }
    const url = new URL(location.href);
    if (url.searchParams.has('lang')) url.searchParams.set('lang', next);
    // Адрес с #вкладкой (#venues, #map…) при том же адресе браузер не перезагружает — тогда перезагружаем сами
    if (url.toString() === location.href) location.reload();
    else location.replace(url.toString());
  }
  window.setLang = setLang;

  function wire() {
    applyLang();
    document.querySelectorAll('[data-lang]').forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.lang === lang));
      btn.addEventListener('click', () => setLang(btn.dataset.lang));
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire);
  else wire();
})();
