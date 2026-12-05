// Панель заведения: вход, пакеты на сегодня, выдача по коду, статистика
(function () {
  // Перевод (lang.js). Берём сразу: Leaflet при загрузке карты тоже займёт window.L
  const L = window.L || ((ru) => ru);
  const { $, $$, fmt, esc, time, discount, toast, typeLabel, plural } = UI;
  const { CATEGORIES, TYPES, TYPE_DEFAULTS, CONFIG } = Store;
  const LIVE = Store.mode === 'live';

  let venueId = null;
  let lookupId = null;   // найденная по коду бронь
  let editingId = null;  // редактируемый пакет

  const ERRORS = {
    bad_login: LIVE ? L('Неверная почта или пароль', 'Пошта немесе құпиясөз қате') : L('Неверный PIN', 'PIN қате'),
    email_not_confirmed: L('Почта не подтверждена. Откройте письмо от Bereke Box и нажмите ссылку', 'Пошта расталмаған. Bereke Box жіберген хатты ашып, сілтемені басыңыз'),
    email_taken: L('Эта почта уже зарегистрирована. Войдите в форме выше', 'Бұл пошта тіркелген. Жоғарыдағы формада кіріңіз'),
    weak_password: L('Пароль слишком простой: минимум 8 символов', 'Құпиясөз тым қарапайым: кемінде 8 таңба'),
    network: L('Нет связи с сервером. Проверьте интернет', 'Сервермен байланыс жоқ. Интернетті тексеріңіз'),
    discount_too_small: L(`Для покупателя пакет должен быть дешевле минимум на ${Math.round(CONFIG.minDiscount * 100)}%`, `Сатып алушы үшін пакет кемінде ${Math.round(CONFIG.minDiscount * 100)}% арзан болуы керек`),
    qty_below_booked: L('Уже есть брони — меньше этого количества поставить нельзя', 'Броньдар бар — бұл саннан азын қоюға болмайды'),
    has_bookings: L('На эти пакеты уже есть брони. Можно уменьшить количество через «Изменить».', 'Бұл пакеттерге бронь бар. Санын «Өзгерту» арқылы азайтуға болады.'),
    not_allowed: L('С этой бронью так нельзя: она уже отменена или выдана', 'Бұл броньмен бұлай істеуге болмайды: одан бас тартылған немесе ол берілген'),
    too_early: L('Время выдачи ещё не закончилось — клиент может успеть прийти', 'Беру уақыты әлі аяқталған жоқ — клиент келіп үлгеруі мүмкін'),
    bad_image: L('Не получилось открыть фото. Выберите снимок в формате JPG или PNG', 'Фотоны ашу мүмкін болмады. JPG немесе PNG форматындағы суретті таңдаңыз'),
    too_big: L('Фото не поместилось. Попробуйте другое', 'Фото сыймады. Басқасын таңдап көріңіз'),
    vt_missing: L('Настройки витрины скоро заработают — мы обновляем сервер. Попробуйте позже', 'Витрина баптаулары жақында іске қосылады — серверді жаңартып жатырмыз. Кейінірек қайталап көріңіз'),
  };
  const errText = (e, fallback) => ERRORS[e && e.message] || fallback || L('Что-то пошло не так. Попробуйте ещё раз', 'Бірдеңе дұрыс болмады. Қайталап көріңіз');

  // Кнопка «занята», пока ждём сервер
  async function busy(btn, label, fn) {
    const old = btn.textContent;
    btn.disabled = true;
    btn.textContent = label;
    try { return await fn(); } finally { btn.disabled = false; btn.textContent = old; }
  }

  // ===== Вход и регистрация =====
  $$('[data-only]').forEach((el) => { el.hidden = el.dataset.only !== Store.mode; });
  $('#rg-type').innerHTML = TYPES.map((t) => `<option value="${t}">${typeLabel(t)}</option>`).join('');

  function renderLogin() {
    if (LIVE) return;
    $('#lg-venue').innerHTML = Store.venues()
      .map((v) => `<option value="${v.id}">${v.emoji} ${esc(v.name)}</option>`).join('');
    $('#lg-pin-hint').textContent = L(`В демо у всех заведений PIN ${CONFIG.demoPin}`, `Демода барлық мекемеде PIN ${CONFIG.demoPin}`);
  }

  $('#login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const error = $('#lg-error');
    error.textContent = '';
    const creds = LIVE
      ? { email: $('#lg-email').value.trim(), password: $('#lg-password').value }
      : { venueId: $('#lg-venue').value, pin: $('#lg-pin').value };
    if (LIVE && (!creds.email || !creds.password)) { error.textContent = L('Введите почту и пароль', 'Пошта мен құпиясөзді енгізіңіз'); return; }
    try {
      await busy($('[type=submit]', e.target), L('Входим…', 'Кіріп жатырмыз…'), () => Store.login(creds));
      $('#login-form').reset();
      enter();
    } catch (ex) {
      error.textContent = errText(ex);
    }
  });

  $('#reg-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const error = $('#rg-error');
    error.textContent = '';
    const data = {
      name: $('#rg-name').value.trim(),
      type: $('#rg-type').value,
      district: $('#rg-district').value.trim(),
      address: $('#rg-address').value.trim(),
      email: $('#rg-email').value.trim(),
      password: $('#rg-password').value,
      phone: Store.normalizePhone($('#rg-phone').value),
    };
    if (!data.name || !data.district || !data.address) { error.textContent = L('Заполните название, микрорайон и адрес', 'Атауын, шағын ауданын және мекенжайын толтырыңыз'); return; }
    if (!data.phone) { error.textContent = L('Укажите телефон для связи: 11 цифр, например +7 701 123 45 67', 'Байланыс телефонын көрсетіңіз: 11 цифр, мысалы +7 701 123 45 67'); return; }
    if (LIVE) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) { error.textContent = L('Проверьте почту', 'Поштаны тексеріңіз'); return; }
      if (data.password.length < 8) { error.textContent = L('Пароль — минимум 8 символов', 'Құпиясөз — кемінде 8 таңба'); return; }
    }
    if (!$('#rg-consent').checked) { error.textContent = L('Отметьте согласие с условиями', 'Шарттармен келісетініңізді белгілеңіз'); return; }
    try {
      const r = await busy($('[type=submit]', e.target), L('Подключаем…', 'Қосып жатырмыз…'), () => Store.register(data));
      $('#reg-form').reset();
      if (r && r.needsConfirm) {
        $('#reg-done').hidden = false;
        $('#reg-done').innerHTML = L(
          `<b>Почти готово!</b> Мы отправили письмо на ${esc(data.email)}. Откройте его, нажмите ссылку и войдите здесь.`,
          `<b>Аз қалды!</b> ${esc(data.email)} мекенжайына хат жібердік. Оны ашып, сілтемені басыңыз да, осы жерден кіріңіз.`);
        return;
      }
      enter();
      if (Store.session()?.active) {
        toast(L('Заведение подключено! Теперь выставьте пакеты', 'Мекеме қосылды! Енді пакеттерді ұсыныңыз'));
        openOfferForm();
      }
    } catch (ex) {
      error.textContent = errText(ex);
    }
  });

  function enter() {
    $('#lg-error').textContent = '';
    $('#rg-error').textContent = '';
    show();
    rememberBookings();
  }

  // ===== Точка заведения на карте =====
  const pointSheet = $('#point-sheet');
  let pointMap = null;
  let pointMarker = null;

  document.addEventListener('click', (e) => {
    if (e.target.closest('[data-pick-point]')) openPointPicker();
  });

  async function openPointPicker() {
    const v = Store.venue(venueId);
    if (!v) return;
    $('#point-error').textContent = '';
    if (!pointSheet.open) pointSheet.showModal();
    try {
      await Maps.load();
    } catch (e) {
      $('#point-error').textContent = L('Не удалось загрузить карту. Проверьте интернет', 'Картаны жүктеу мүмкін болмады. Интернетті тексеріңіз');
      return;
    }
    const p = Maps.pointOf(v);
    const start = p ? [p.lat, p.lng] : Maps.AKTAU;
    const zoom = p && !p.approx ? 17 : p ? 15 : 13;
    if (!pointMap) {
      pointMap = Maps.create($('#point-map'), start, zoom);
      pointMap.on('click', (e) => setPoint(e.latlng));
    } else {
      pointMap.setView(start, zoom);
    }
    if (pointMarker) { pointMarker.remove(); pointMarker = null; }
    if (p && !p.approx) setPoint({ lat: p.lat, lng: p.lng });
    setTimeout(() => pointMap.invalidateSize(), 50);
  }

  function setPoint(ll) {
    const LL = Maps.lib(); // библиотека карты Leaflet
    if (pointMarker) { pointMarker.setLatLng(ll); return; }
    pointMarker = LL.marker(ll, {
      draggable: true,
      icon: LL.divIcon({ className: '', html: '<div class="pin is-active"><span>✓</span></div>', iconSize: [40, 40], iconAnchor: [20, 48] }),
    }).addTo(pointMap);
  }

  $('#point-save').addEventListener('click', async () => {
    const error = $('#point-error');
    if (!pointMarker) { error.textContent = L('Нажмите на карте, где находится заведение', 'Картада мекеме орналасқан жерді басыңыз'); return; }
    const { lat, lng } = pointMarker.getLatLng();
    if (!Maps.valid(lat, lng)) { error.textContent = L('Точка должна быть в Мангистауской области', 'Нүкте Маңғыстау облысында болуы керек'); return; }
    const btn = $('#point-save');
    btn.disabled = true;
    error.textContent = '';
    try {
      await Store.saveVenue(venueId, { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) });
      pointSheet.close();
      toast(L('Точка сохранена — покупатели увидят вас на карте', 'Нүкте сақталды — сатып алушылар сізді картада көреді'));
      renderDash();
    } catch (err) {
      error.textContent = err.message === 'network'
        ? L('Нет связи с сервером. Проверьте интернет', 'Сервермен байланыс жоқ. Интернетті тексеріңіз')
        : L('Не получилось сохранить точку. Обновите страницу и попробуйте ещё раз', 'Нүктені сақтау мүмкін болмады. Бетті жаңартып, қайталап көріңіз');
    } finally {
      btn.disabled = false;
    }
  });

  pointSheet.addEventListener('click', (e) => {
    if (e.target === pointSheet || e.target.closest('[data-close-point]')) pointSheet.close();
  });

  $('#logout').addEventListener('click', async () => {
    lookupId = null;
    // вышли из кабинета — этот телефон больше не получает брони заведения
    if (window.BBPush && window.BBPush.partnerOn()) await window.BBPush.disablePartner().catch(() => {});
    await Store.logout();
    show();
  });

  // ===== Push: «Уведомления о бронях» на телефон =====
  // Карточку создаём здесь, а не в partner.html: она нужна, только если сервер и браузер умеют push.
  const pushTip = document.createElement('div');
  pushTip.className = 'result result--tip push-tip';
  pushTip.hidden = true;
  $('#stats').before(pushTip);
  // стили карточки — здесь же, рядом с ней (включено — спокойная, без оранжевого фона)
  document.head.insertAdjacentHTML('beforeend', `<style>
    .push-tip .btn { justify-self: start; }
    .push-tip--on { background: var(--bg); grid-template-columns: 1fr auto; align-items: center; column-gap: 12px; }
    .push-tip--on .hint { grid-column: 1; }
    .push-tip--on .btn { grid-column: 2; grid-row: 1 / span 2; }
  </style>`);
  const pushOn = () => Boolean(window.BBPush) && (!LIVE || Boolean(CONFIG.pushKey))
    && (window.BBPush.supported() || window.BBPush.needsInstall());
  const PUSH_ERR = {
    denied: () => L('Уведомления запрещены в настройках браузера. Разрешите их для berekebox.kz и попробуйте снова.',
      'Браузер баптауында хабарландыруға тыйым салынған. berekebox.kz үшін рұқсат беріп, қайталап көріңіз.'),
    ios_install: () => L('На iPhone уведомления работают из приложения: «Поделиться» → «На экран „Домой“», затем откройте кабинет с экрана.',
      'iPhone-да хабарландыру қосымшадан жұмыс істейді: «Бөлісу» → «Басты экранға», содан кейін кабинетті экраннан ашыңыз.'),
    unsupported: () => L('Этот браузер не умеет уведомления. Откройте кабинет в Chrome или Safari.',
      'Бұл браузер хабарландыруды қолдамайды. Кабинетті Chrome немесе Safari-де ашыңыз.'),
  };
  let pushBusy = false;
  function renderPushTip(isActive) {
    pushTip.hidden = !pushOn();
    if (pushTip.hidden) return;
    const on = window.BBPush.partnerOn();
    const html = on
      ? `<b>${L('🔔 Уведомления о бронях включены', '🔔 Бронь хабарландыруы қосулы')}</b>
        <span class="hint">${L('Телефон сообщит о новой брони и отмене, даже если кабинет закрыт.', 'Кабинет жабық болса да, телефон жаңа бронь мен болдырмау туралы хабарлайды.')}</span>
        <button class="btn btn--light btn--small" type="button" data-push-partner="off">${L('Отключить', 'Өшіру')}</button>`
      : `<b>${L('🔔 Уведомления о бронях на телефон', '🔔 Бронь туралы хабарландыру телефонға')}</b>
        <span class="hint">${isActive
          ? L('Телефон сам скажет о новой брони и отмене — кабинет можно не держать открытым.', 'Жаңа бронь мен болдырмау туралы телефон өзі хабарлайды — кабинетті ашық ұстаудың қажеті жоқ.')
          : L('Сразу узнаете, когда мы включим заведение, а потом — о каждой брони.', 'Мекемені іске қосқанымызды бірден білесіз, кейін — әр бронь туралы.')}</span>
        <button class="btn btn--small" type="button" data-push-partner="on">${L('Включить', 'Қосу')}</button>`;
    // кабинет перерисовывается каждые 15 секунд — карточку трогаем, только если она изменилась
    if (pushTip.dataset.html !== html) { pushTip.innerHTML = html; pushTip.dataset.html = html; }
    pushTip.classList.toggle('push-tip--on', on);
  }
  pushTip.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-push-partner]');
    if (!btn || pushBusy) return;
    if (!LIVE) {
      toast(L('В демо уведомления не подключены — в рабочей версии придут на телефон', 'Демода хабарландыру қосылмаған — жұмыс нұсқасында телефонға келеді'));
      return;
    }
    pushBusy = true;
    btn.disabled = true;
    try {
      if (btn.dataset.pushPartner === 'on') {
        await window.BBPush.enablePartner();
        toast(L('Готово! Сейчас придёт проверочное уведомление', 'Дайын! Қазір тексеру хабарландыруы келеді'));
      } else {
        await window.BBPush.disablePartner();
        toast(L('Уведомления о бронях отключены', 'Бронь хабарландыруы өшірілді'));
      }
    } catch (err) {
      const msg = PUSH_ERR[err && err.code];
      toast(msg ? msg() : L('Не получилось. Проверьте интернет и попробуйте ещё раз.', 'Болмады. Интернетті тексеріп, қайталап көріңіз.'));
    }
    pushBusy = false;
    pushTip.dataset.html = '';
    if (venueId) renderDash();
  });
  if (window.BBPush) {
    const before = window.BBPush.partnerOn();
    window.BBPush.sync().then(() => { if (window.BBPush.partnerOn() !== before && venueId) { pushTip.dataset.html = ''; renderDash(); } }).catch(() => {});
  }

  // ===== «Моя витрина»: фото в окне, цвет навеса, надпись на стекле =====
  // Карточку с предпросмотром и окно настроек создаём здесь (partner.html не трогаем). Рисунок — vitrina.js.
  const VT_ON = Boolean(window.Vitrina);
  const SLOGAN_MAX = VT_ON ? Vitrina.SLOGAN_MAX : 25;
  const vtCard = document.createElement('div');
  vtCard.className = 'vtp';
  vtCard.hidden = true;
  $('#stats').after(vtCard);
  const vtDialog = document.createElement('dialog');
  vtDialog.className = 'sheet sheet--center vtd';
  vtDialog.innerHTML = `
    <div class="sheet__inner">
      <button class="sheet__close" type="button" data-vt-close aria-label="${L('Закрыть', 'Жабу')}">×</button>
      <div id="vtd-prev"></div>
      <h2 class="vtd__title">${L('Моя витрина', 'Менің витринам')}</h2>
      <p class="hint vtd__lead">${L('Так покупатели видят ваше заведение, когда нажимают на него. Пакеты на полке появляются сами, когда вы их выставляете.',
        'Сатып алушылар мекемеңізді басқанда осылай көреді. Сөредегі пакеттер оларды ұсынғанда өздігінен шығады.')}</p>
      <div class="field">
        <span class="vtd__label">${L('Фото в окне', 'Терезедегі фото')}</span>
        <div class="vtd__photo">
          <span class="vtd__pic" id="vtd-pic"></span>
          <span class="vtd__photo-text"><b id="vtd-photo-state"></b>
            <span class="hint">${L('Лучше всего — фото вашей витрины или зала, горизонтальное.', 'Ең жақсысы — витринаңыздың немесе залдың көлденең фотосы.')}</span></span>
        </div>
        <div class="vtd__photo-btns">
          <label class="btn btn--light btn--small" id="vtd-upload"><span id="vtd-upload-text"></span><input type="file" accept="image/*" id="vtd-file" hidden></label>
          <button type="button" class="btn btn--light btn--small" id="vtd-photo-remove">${L('Убрать', 'Алып тастау')}</button>
        </div>
      </div>
      <div class="field">
        <span class="vtd__label">${L('Цвет навеса', 'Шатыр түсі')}</span>
        <div class="vtd__colors" id="vtd-colors" role="radiogroup" aria-label="${L('Цвет навеса', 'Шатыр түсі')}"></div>
      </div>
      <div class="field">
        <label for="vtd-slogan" class="vtd__label">${L('Надпись на стекле', 'Әйнектегі жазу')}</label>
        <input id="vtd-slogan" maxlength="${SLOGAN_MAX}" autocomplete="off" placeholder="${L('Например: Хлеб на закваске', 'Мысалы: Ашытқысыз нан')}">
        <span class="hint"><span id="vtd-count">0</span>/${SLOGAN_MAX} · ${L('коротко: чем вы особенные', 'қысқаша: ерекшелігіңіз')}</span>
      </div>
      <p class="error-text" id="vtd-error"></p>
      <button class="btn btn--block" type="button" id="vtd-save">${L('Сохранить витрину', 'Витринаны сақтау')}</button>
    </div>`;
  document.body.append(vtDialog);
  document.head.insertAdjacentHTML('beforeend', `<style>
    .vtp { display: grid; gap: 10px; padding: 14px; border: 1px solid var(--line); border-radius: 18px; background: #fff; }
    .vtp__head { display: flex; justify-content: space-between; align-items: center; gap: 10px; }
    .vtp__head b { font-size: 16px; }
    .vtp__frame { position: relative; height: 174px; overflow: hidden; border-radius: 14px; cursor: pointer; }
    .vtp__frame .vt { width: 166.667%; margin: 0; border-radius: 0; transform: scale(.6); transform-origin: 0 0; pointer-events: none; }
    .vtd .vt { pointer-events: none; }
    .vtd #vtd-prev { position: sticky; top: 0; z-index: 2; margin: -20px -20px 0; }
    .vtd #vtd-prev .vt { margin: 0; }
    .vtd .sheet__close { z-index: 3; }
    .vtd__title { padding: 0; }
    .vtd__lead { margin: -8px 0 0; }
    .vtd__label { font-size: 14px; font-weight: 700; }
    .vtd__photo { display: flex; align-items: center; gap: 12px; }
    .vtd__pic { flex-shrink: 0; display: grid; place-items: center; width: 64px; height: 48px; overflow: hidden;
      border-radius: 10px; background: var(--bg); font-size: 22px; }
    .vtd__pic img { width: 100%; height: 100%; object-fit: cover; }
    .vtd__photo-text { display: grid; gap: 2px; }
    .vtd__photo-btns { display: flex; flex-wrap: wrap; gap: 8px; }
    .vtd__photo-btns .btn { cursor: pointer; }
    .vtd__colors { display: flex; flex-wrap: wrap; gap: 10px; }
    .vtd__color { width: 38px; height: 38px; padding: 0; border: 3px solid #fff; border-radius: 50%; cursor: pointer;
      box-shadow: 0 0 0 1px var(--line); background: var(--c); }
    .vtd__color[aria-checked="true"] { box-shadow: 0 0 0 2.5px var(--ink); }
    .vtd__color--auto { width: auto; padding: 0 12px; border-radius: 999px; background: var(--bg); font: inherit; font-size: 13px; font-weight: 700; color: var(--ink); }
  </style>`);

  let vtDraft = null;      // что выбрано в окне, пока не сохранено
  let vtBusy = false;
  const vtView = (v) => ({ ...v, ...(vtDraft || {}) });
  const vtPreview = (v) => Vitrina.sceneHTML(v, Store.offersOf(venueId), { still: true, sample: true });

  function renderVtCard(v) {
    vtCard.hidden = !VT_ON;
    if (!VT_ON) return;
    const set = Boolean(v.vtPhoto || v.vtSlogan || v.vtColor);
    const html = `
      <div class="vtp__head">
        <b>${L('🏪 Моя витрина', '🏪 Менің витринам')}</b>
        <button class="btn btn--small${set ? ' btn--light' : ''}" type="button" data-vt-open>${set ? L('Изменить', 'Өзгерту') : L('Настроить', 'Баптау')}</button>
      </div>
      <span class="hint">${set ? L('Так вас видят покупатели. Нажмите, чтобы поменять фото, цвет или надпись.', 'Сатып алушылар сізді осылай көреді. Фото, түс немесе жазуды өзгерту үшін басыңыз.')
        : L('Добавьте фото витрины, цвет навеса и надпись — покупатели увидят ваше заведение «вживую».', 'Витрина фотосын, шатыр түсін және жазуды қосыңыз — сатып алушылар мекемеңізді «тірідей» көреді.')}</span>
      <div class="vtp__frame" data-vt-open aria-hidden="true">${vtPreview(v)}</div>`;
    // кабинет перерисовывается каждые 15 секунд — трогаем, только если изменилось
    if (vtCard.dataset.html !== html) { vtCard.innerHTML = html; vtCard.dataset.html = html; }
  }

  function renderVtDialog() {
    const v = vtView(Store.venue(venueId));
    $('#vtd-prev').innerHTML = vtPreview(v);
    const vtPic = Store.photoUrl(v.vtPhoto);
    const venuePic = Store.photoUrl(v.photo);
    $('#vtd-pic').innerHTML = vtPic || venuePic ? `<img src="${esc(vtPic || venuePic)}" alt="">` : '🥐';
    $('#vtd-photo-state').textContent = vtPic ? L('Ваше фото витрины', 'Витринаңыздың фотосы')
      : venuePic ? L('Сейчас: фото заведения', 'Қазір: мекеме фотосы') : L('Сейчас: рисунки', 'Қазір: суреттер');
    $('#vtd-upload-text').textContent = vtPic ? L('Заменить фото', 'Фотоны ауыстыру') : L('Загрузить фото', 'Фото жүктеу');
    $('#vtd-photo-remove').hidden = !vtPic;
    const cur = v.vtColor && Vitrina.COLORS[v.vtColor] ? v.vtColor : '';
    $('#vtd-colors').innerHTML = `<button type="button" class="vtd__color vtd__color--auto" role="radio" data-vt-color=""
        aria-checked="${!cur}" title="${L('Как у типа заведения', 'Мекеме түріне сай')}">${L('Авто', 'Авто')}</button>`
      + Object.entries(Vitrina.COLORS).map(([k, c]) => `<button type="button" class="vtd__color" role="radio" data-vt-color="${k}"
        aria-checked="${cur === k}" aria-label="${esc(c.name)}" title="${esc(c.name)}" style="--c:${c.hex}"></button>`).join('');
    $('#vtd-count').textContent = String($('#vtd-slogan').value.length);
  }

  function openVtDialog() {
    if (!VT_ON) return;
    const v = Store.venue(venueId);
    vtDraft = { vtColor: v.vtColor || null, vtSlogan: v.vtSlogan || '', vtPhoto: v.vtPhoto || null };
    $('#vtd-slogan').value = vtDraft.vtSlogan;
    $('#vtd-error').textContent = '';
    renderVtDialog();
    vtDialog.showModal();
  }
  vtCard.addEventListener('click', (e) => { if (e.target.closest('[data-vt-open]')) openVtDialog(); });
  vtDialog.addEventListener('click', (e) => {
    if (e.target === vtDialog || e.target.closest('[data-vt-close]')) { vtDialog.close(); return; }
    const c = e.target.closest('[data-vt-color]');
    if (c && vtDraft) { vtDraft.vtColor = c.dataset.vtColor || null; renderVtDialog(); }
  });
  vtDialog.addEventListener('close', () => { vtDraft = null; });
  $('#vtd-slogan').addEventListener('input', (e) => {
    if (!vtDraft) return;
    vtDraft.vtSlogan = e.target.value;
    $('#vtd-count').textContent = String(e.target.value.length);
    $('#vtd-prev').innerHTML = vtPreview(vtView(Store.venue(venueId)));
  });
  $('#vtd-photo-remove').addEventListener('click', () => { if (vtDraft) { vtDraft.vtPhoto = null; renderVtDialog(); } });
  $('#vtd-file').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file || vtBusy || !vtDraft) return;
    vtBusy = true;
    $('#vtd-save').disabled = true;
    $('#vtd-photo-state').textContent = L('Загружаем фото…', 'Фото жүктелуде…');
    try {
      const path = await Store.uploadPhoto(venueId, file);
      if (vtDraft) vtDraft.vtPhoto = path;
      $('#vtd-error').textContent = '';
    } catch (ex) {
      $('#vtd-error').textContent = errText(ex, L('Не получилось загрузить фото. Проверьте интернет', 'Фотоны жүктеу мүмкін болмады. Интернетті тексеріңіз'));
    }
    vtBusy = false;
    $('#vtd-save').disabled = false;
    if (vtDraft) renderVtDialog();
  });
  $('#vtd-save').addEventListener('click', async () => {
    if (!vtDraft) return;
    const v = Store.venue(venueId);
    const slogan = $('#vtd-slogan').value.trim().replace(/\s+/g, ' ').slice(0, SLOGAN_MAX);
    if (/https?:|www\.|\.(kz|com|ru)\b/i.test(slogan)) {
      $('#vtd-error').textContent = L('Без ссылок, пожалуйста — коротко о заведении', 'Сілтемесіз, өтінеміз — мекеме туралы қысқаша');
      return;
    }
    // отправляем только изменённое
    const patch = {};
    if ((vtDraft.vtColor || null) !== (v.vtColor || null)) patch.vtColor = vtDraft.vtColor || null;
    if (slogan !== (v.vtSlogan || '')) patch.vtSlogan = slogan || null;
    if ((vtDraft.vtPhoto || null) !== (v.vtPhoto || null)) patch.vtPhoto = vtDraft.vtPhoto || null;
    if (!Object.keys(patch).length) { vtDialog.close(); return; }
    try {
      await busy($('#vtd-save'), L('Сохраняем…', 'Сақтап жатырмыз…'), () => Store.saveVenue(venueId, patch));
      vtDialog.close();
      vtCard.dataset.html = '';
      renderDash();
      toast(L('Витрина сохранена — покупатели уже видят', 'Витрина сақталды — сатып алушылар көріп тұр'));
    } catch (ex) {
      $('#vtd-error').textContent = errText(ex);
    }
  });

  // ===== Кабинет =====
  function renderDash() {
    const v = Store.venue(venueId);
    const isActive = Store.session()?.active !== false;
    $('#pending').hidden = isActive;
    renderPushTip(isActive);
    const wa = ((window.QALMASYN_CONFIG || {}).adminWhatsapp || '').replace(/\D/g, '');
    $('#pending-wa').hidden = !wa;
    if (wa) {
      const text = L(`Здравствуйте! Зарегистрировал заведение «${v.name}» (${v.address}) в Bereke Box. Прошу подключить.`,
        `Сәлеметсіз бе! Bereke Box-та «${v.name}» (${v.address}) мекемесін тіркедім. Іске қосуыңызды сұраймын.`);
      $('#pending-wa').href = `https://wa.me/${wa}?text=${encodeURIComponent(text)}`;
    }
    $('#add-offer').disabled = !isActive;
    const pic = Store.photoUrl(v.photo);
    $('#vb-pic').innerHTML = pic ? `<img src="${esc(pic)}" alt="">` : esc(v.emoji);
    $('#vb-emoji').classList.toggle('has-photo', !!pic);
    $('#photo-tip').hidden = !!pic;
    $('#vb-name').textContent = v.name;
    $('#vb-meta').textContent = `${typeLabel(v.type)} · ${v.address}`;
    const pt = Maps.pointOf(v);
    $('#map-tip').hidden = !!(pt && !pt.approx);
    // «О себе» — подсказка, когда фото и точка уже есть (чтобы не вываливать все советы сразу)
    $('#about-tip').hidden = Boolean(v.about) || !$('#photo-tip').hidden || !$('#map-tip').hidden;
    renderVtCard(v);

    const offers = Store.offersOf(venueId);
    const bookings = Store.bookingsOf(venueId);
    const active = bookings.filter((b) => b.status !== 'cancelled');
    const picked = bookings.filter((b) => b.status === 'picked');
    const packs = (list) => list.reduce((s, b) => s + (b.qty || 1), 0);
    const revenue = picked.reduce((sum, b) => sum + (Store.offer(b.offerId)?.price || 0) * (b.qty || 1), 0);
    const total = offers.reduce((sum, o) => sum + o.qty, 0);

    $('#stats').innerHTML = `
      <div class="stat"><b>${total}</b><span>${L('пакетов выставлено', 'пакет ұсынылды')}</span></div>
      <div class="stat"><b>${packs(active)}</b><span>${L('забронировано', 'брондалды')}</span></div>
      <div class="stat"><b>${packs(picked)}</b><span>${L('выдано', 'берілді')}</span></div>
      <div class="stat"><b>${fmt(revenue)}</b><span>${L('ваша выручка', 'сіздің түсіміңіз')}</span>
        <small>${L('комиссия 0% — все деньги ваши', 'комиссия 0% — барлық ақша сіздікі')}</small></div>`;

    renderOffers(offers);
    renderBookings(bookings);
    renderLookup();
    ensureReport();
  }

  function renderOffers(offers) {
    $('#offer-list').innerHTML = offers.length ? offers.map((o) => {
      const cat = CATEGORIES[o.category];
      const booked = Store.bookedCount(o);
      return `
        <div class="rowitem">
          <div class="rowitem__main">
            <div class="rowitem__title">${cat.emoji} ${o.title ? esc(o.title) : cat.label} — ${L(`${booked} из ${o.qty} забронировано`, `${o.qty} пакеттің ${booked} брондалды`)}</div>
            <div class="rowitem__meta">${L(
              `Выдача ${o.pickupFrom}–${o.pickupTo} · ваша цена ${fmt(o.price)} · покупатель видит ${fmt(Store.buyerPrice(o))} вместо ${fmt(o.oldPrice)} (−${discount(o)}%)`,
              `Беру ${o.pickupFrom}–${o.pickupTo} · сіздің бағаңыз ${fmt(o.price)} · сатып алушы ${fmt(o.oldPrice)} орнына ${fmt(Store.buyerPrice(o))} көреді (−${discount(o)}%)`)}</div>
            ${o.description ? `<div class="rowitem__meta">${esc(o.description)}</div>` : ''}
          </div>
          <div class="rowitem__actions">
            <button class="btn btn--light btn--tiny" data-edit="${o.id}">${L('Изменить', 'Өзгерту')}</button>
            ${!booked || Store.available(o) > 0 ? `<button class="btn btn--danger btn--tiny" data-remove="${o.id}">${L('Снять', 'Алып тастау')}</button>` : ''}
          </div>
        </div>`;
    }).join('') : `<div class="empty">${L('Сегодня пакетов нет. Нажмите «Выставить пакеты», когда поймёте, что останется к вечеру.', 'Бүгін пакет жоқ. Кешке не қалатынын білгенде «Пакеттерді ұсыну» батырмасын басыңыз.')}</div>`;
  }

  const STATUS = {
    booked: [L('Ждёт выдачи', 'Беруді күтуде'), 'pill--warn'],
    picked: [L('Выдан', 'Берілді'), 'pill--done'],
    no_show: [L('Не пришёл', 'Келмеді'), 'pill--muted'],
    cancelled: [L('Отменена', 'Бас тартылды'), 'pill--muted'],
  };
  const ORDER = { booked: 0, picked: 1, no_show: 2, cancelled: 3 };

  function renderBookings(bookings) {
    const sorted = [...bookings].sort((a, b) => ORDER[a.status] - ORDER[b.status] || b.createdAt - a.createdAt);
    $('#booking-list').innerHTML = sorted.length ? sorted.map((b) => {
      const o = Store.offer(b.offerId);
      const [label, cls] = STATUS[b.status] || [b.status, 'pill--muted'];
      const late = b.status === 'booked' && Store.pickupEnded(o);
      return `
        <div class="rowitem">
          <div class="rowitem__main">
            <div class="rowitem__title">${b.code} · ${esc(b.name)}${(b.qty || 1) > 1 ? ` · <span class="qty-badge">×${b.qty}</span>` : ''}</div>
            <div class="rowitem__meta">${esc(b.phone)} · ${o ? (o.title ? esc(o.title) : CATEGORIES[o.category].label) + ((b.qty || 1) > 1 ? ` × ${b.qty}` : '') + ', ' + fmt(o.price * (b.qty || 1)) : ''} · ${L('бронь в', 'бронь уақыты')} ${time(b.createdAt)}</div>
          </div>
          <div class="rowitem__actions">
            <span class="pill ${cls}">${label}</span>
            ${b.status === 'booked' ? `<button class="btn btn--tiny" data-pick="${b.id}">${L('Выдать', 'Беру')}</button>` : ''}
            ${late ? `<button class="btn btn--light btn--tiny" data-noshow="${b.id}">${L('Не пришёл', 'Келмеді')}</button>` : ''}
          </div>
        </div>`;
    }).join('') : `<div class="empty">${L('Пока никто не забронировал. Брони появятся здесь сразу.', 'Әзірге ешкім брондаған жоқ. Броньдар осында бірден пайда болады.')}</div>`;
  }

  // ===== Выдача по коду =====
  $('#lookup-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const input = $('#lookup-input').value;
    const b = Store.findByCode(venueId, input);
    lookupId = b ? b.id : 'not_found';
    renderLookup(input);
  });

  function renderLookup(input) {
    const el = $('#lookup-result');
    if (!lookupId) { el.innerHTML = ''; return; }
    if (lookupId === 'not_found') {
      el.innerHTML = L(
        `<div class="result result--bad"><b>Бронь не найдена</b>
        <span class="hint">Проверьте 3 цифры кода${input ? ` (вы ввели «${esc(input)}»)` : ''}. Брони других заведений здесь не видны.</span></div>`,
        `<div class="result result--bad"><b>Бронь табылмады</b>
        <span class="hint">Кодтың 3 цифрын тексеріңіз${input ? ` (сіз «${esc(input)}» енгіздіңіз)` : ''}. Басқа мекемелердің броньдары мұнда көрінбейді.</span></div>`);
      return;
    }
    const b = Store.booking(lookupId);
    if (!b) { lookupId = null; el.innerHTML = ''; return; } // бронь пропала (новый день, сброс демо)
    const o = Store.offer(b.offerId);
    const info = `
      <div class="kv">
        <div><span>${L('Клиент', 'Клиент')}</span><b>${esc(b.name)}, ${esc(b.phone)}</b></div>
        <div><span>${L('Пакет', 'Пакет')}</span><b>${o ? (o.title ? esc(o.title) : CATEGORIES[o.category].label) : '—'}</b></div>
        <div><span>${L('Количество', 'Саны')}</span><b${(b.qty || 1) > 1 ? ' class="qty-badge"' : ''}>${b.qty || 1} ${L(plural(b.qty || 1, ['пакет', 'пакета', 'пакетов']), 'пакет')}</b></div>
        <div><span>${L('Получить оплату', 'Алынатын төлем')}</span><b>${o ? fmt(o.price * (b.qty || 1)) : '—'}</b></div>
      </div>`;
    const payBtn = L('Оплачено, выдать пакет', 'Төленді, пакетті беру');
    if (b.status === 'booked') {
      el.innerHTML = `<div class="result result--ok"><b>✅ ${b.code} — ${L('бронь действительна', 'бронь жарамды')}</b>${info}
        <button class="btn btn--block" data-pick="${b.id}">${payBtn}</button></div>`;
    } else if (b.status === 'no_show') {
      el.innerHTML = `<div class="result result--ok"><b>⏰ ${b.code} — ${L('отмечен «Не пришёл», но бронь можно выдать', '«Келмеді» деп белгіленген, бірақ пакетті беруге болады')}</b>${info}
        <button class="btn btn--block" data-pick="${b.id}">${payBtn}</button></div>`;
    } else if (b.status === 'picked') {
      el.innerHTML = `<div class="result result--bad"><b>⚠️ ${b.code} — ${L(`уже выдан в ${time(b.pickedAt)}`, `${time(b.pickedAt)} уақытында беріліп қойған`)}</b>${info}</div>`;
    } else {
      el.innerHTML = `<div class="result result--bad"><b>✖ ${b.code} — ${L('клиент отменил бронь', 'клиент броньнан бас тартты')}</b>${info}</div>`;
    }
  }

  // ===== Кнопки в списках =====
  $('#dash').addEventListener('click', async (e) => {
    const pick = e.target.closest('[data-pick]');
    const edit = e.target.closest('[data-edit]');
    const remove = e.target.closest('[data-remove]');
    const noshow = e.target.closest('[data-noshow]');

    if (noshow) {
      const b = Store.booking(noshow.dataset.noshow);
      if (!confirm(L(`${b.code}, ${b.name}: клиент не пришёл за пакетом?

После ${CONFIG.maxNoShows || 2} неявок номер ${b.phone} больше не сможет бронировать.`, `${b.code}, ${b.name}: клиент пакетті алуға келмеді ме?

${CONFIG.maxNoShows || 2} рет келмей қалғаннан кейін ${b.phone} нөмірі енді брондай алмайды.`))) return;
      noshow.disabled = true;
      try {
        await Store.markNoShow(b.id);
        toast(L(`${b.code}: отмечено «Не пришёл». Пакет можно продать как обычно`, `${b.code}: «Келмеді» деп белгіленді. Пакетті әдеттегідей сатуға болады`));
        show();
      } catch (ex) {
        noshow.disabled = false;
        toast(errText(ex));
      }
    }

    if (pick) {
      const b = Store.booking(pick.dataset.pick);
      pick.disabled = true;
      try {
        await Store.pickUp(b.id);
        lookupId = null;
        $('#lookup-input').value = '';
        toast(L(`${b.code} выдан`, `${b.code} берілді`));
        show();
      } catch (ex) {
        pick.disabled = false;
        toast(errText(ex));
      }
    }
    if (edit) openOfferForm(edit.dataset.edit);
    if (remove) {
      const o = Store.offer(remove.dataset.remove);
      const active = Store.bookedCount(o);
      if (active >= o.qty) {
        toast(L('Все пакеты уже забронированы — новых броней не будет. Брони остаются в силе.', 'Барлық пакет брондалып қойған — жаңа бронь болмайды. Броньдар күшінде қалады.'));
        return;
      }
      // Есть брони: удалить пакет нельзя (брони к нему привязаны) — закрываем продажу остатка
      if (active) {
        const left = o.qty - active;
        if (!confirm(L(`Снять с продажи оставшиеся пакеты (${left})?\n\nБрони (${active}) остаются — выдайте их как обычно.`,
          `Қалған пакеттерді (${left}) сатылымнан алу керек пе?\n\nБроньдар (${active}) күшінде қалады — оларды әдеттегідей беріңіз.`))) return;
        try {
          await Store.saveOffer({ id: o.id, venueId: o.venueId, category: o.category, title: o.title, description: o.description, qty: active,
            price: o.price, oldPrice: o.oldPrice, pickupFrom: o.pickupFrom, pickupTo: o.pickupTo, photo: o.photo });
          toast(L('Остальные пакеты сняты с продажи', 'Қалған пакеттер сатылымнан алынды'));
          show();
        } catch (ex) { toast(errText(ex)); }
        return;
      }
      if (!confirm(L('Снять пакеты с продажи?', 'Пакеттерді сатылымнан алу керек пе?'))) return;
      try { await Store.removeOffer(o.id); toast(L('Пакеты сняты', 'Пакеттер сатылымнан алынды')); show(); } catch (ex) { toast(errText(ex)); }
    }
  });

  // ===== Фото заведения =====
  async function setVenuePhoto(input) {
    const file = input.files[0];
    input.value = '';
    if (!file) return;
    toast(L('Загружаем фото…', 'Фото жүктелуде…'));
    try {
      const photo = await Store.uploadPhoto(venueId, file);
      await Store.saveVenue(venueId, { photo });
      toast(L('Фото сохранено — покупатели его уже видят', 'Фото сақталды — сатып алушылар оны көріп тұр'));
      show();
    } catch (ex) {
      toast(errText(ex, L('Не получилось загрузить фото. Проверьте интернет', 'Фотоны жүктеу мүмкін болмады. Интернетті тексеріңіз')));
    }
  }
  $('#vb-file').addEventListener('change', (e) => setVenuePhoto(e.target));
  $('#tip-file').addEventListener('change', (e) => setVenuePhoto(e.target));

  // ===== Форма пакета =====
  const dialog = $('#offer-dialog');
  let offerPhoto = null;   // путь к фото пакета (или null)

  function renderOfferPhoto() {
    const url = Store.photoUrl(offerPhoto);
    $('#of-photo-pic').innerHTML = url ? `<img src="${esc(url)}" alt="">` : '<span>📷</span>';
    $('#of-photo-btn').textContent = url ? L('Заменить', 'Ауыстыру') : L('Добавить фото', 'Фото қосу');
    $('#of-photo-remove').hidden = !url;
  }

  $('#of-file').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    const btn = $('#of-photo-btn');
    btn.textContent = L('Загружаем…', 'Жүктелуде…');
    $('#of-submit').disabled = true;
    try {
      offerPhoto = await Store.uploadPhoto(venueId, file);
      $('#of-error').textContent = '';
    } catch (ex) {
      $('#of-error').textContent = errText(ex, L('Не получилось загрузить фото. Проверьте интернет', 'Фотоны жүктеу мүмкін болмады. Интернетті тексеріңіз'));
    } finally {
      $('#of-submit').disabled = false;
      renderOfferPhoto();
    }
  });
  $('#of-photo-remove').addEventListener('click', () => { offerPhoto = null; renderOfferPhoto(); });
  $('#of-category').innerHTML = Object.entries(CATEGORIES)
    .map(([key, c]) => `<option value="${key}">${c.emoji} ${c.label}</option>`).join('');

  function openOfferForm(id) {
    editingId = id || null;
    const o = id ? Store.offer(id) : null;
    const v = Store.venue(venueId);
    const last = Store.offersOf(venueId).slice(-1)[0]; // подставим прошлые значения — быстрее

    const src = o || last || {
      category: (TYPE_DEFAULTS[v.type] || TYPE_DEFAULTS['Другое']).category,
      description: '', qty: 3, price: 1000, oldPrice: 3000, pickupFrom: '20:30', pickupTo: '21:00',
    };
    $('#of-title').textContent = o ? L('Изменить пакеты', 'Пакеттерді өзгерту') : L('Выставить пакеты', 'Пакеттерді ұсыну');
    $('#of-submit').textContent = o ? L('Сохранить', 'Сақтау') : L('Выставить', 'Ұсыну');
    $('#of-category').value = src.category;
    $('#of-name').value = o ? o.title || '' : (last ? last.title || '' : '');
    $('#of-desc').value = o ? o.description : (last ? last.description : '');
    $('#of-qty').value = src.qty;
    $('#of-price').value = src.price;
    $('#of-old').value = src.oldPrice;
    $('#of-from').value = src.pickupFrom;
    $('#of-to').value = src.pickupTo;
    offerPhoto = src.photo || null;
    renderOfferPhoto();
    $('#of-error').textContent = '';
    updateSummary();
    dialog.showModal();
  }

  function readForm() {
    return {
      category: $('#of-category').value,
      title: $('#of-name').value.trim().replace(/\s+/g, ' ').slice(0, 40),
      description: $('#of-desc').value.trim(),
      qty: parseInt($('#of-qty').value, 10) || 0,
      price: parseInt($('#of-price').value, 10) || 0,
      oldPrice: parseInt($('#of-old').value, 10) || 0,
      pickupFrom: $('#of-from').value,
      pickupTo: $('#of-to').value,
    };
  }

  function updateSummary() {
    const f = readForm();
    const max = Store.maxVenuePrice(f.oldPrice);
    $('#of-max').textContent = f.oldPrice > 0
      ? (max > 0
        ? L(`Не больше ${fmt(max)}, чтобы скидка для покупателя была от ${Math.round(CONFIG.minDiscount * 100)}%`,
          `Ең көбі ${fmt(max)}: сонда сатып алушыға жеңілдік кемінде ${Math.round(CONFIG.minDiscount * 100)}% болады`)
        : L('Слишком маленькая обычная стоимость', 'Әдеттегі бағасы тым аз'))
      : '';
    $('#of-summary').textContent = f.qty > 0 && f.price > 0 && f.oldPrice > 0
      ? (CONFIG.buyerFee
        ? L(`Покупатель увидит ${fmt(Store.buyerPrice(f))} (−${discount(f)}%): ${fmt(f.price)} заплатит вам на кассе и ${fmt(CONFIG.buyerFee)} — сбор сервиса. Если разберут все, вы получите ${fmt(f.qty * f.price)}.`,
          `Сатып алушы ${fmt(Store.buyerPrice(f))} бағасын көреді (−${discount(f)}%): ${fmt(f.price)} сізге кассада төлейді, ${fmt(CONFIG.buyerFee)} — сервистік алым. Барлығын алып кетсе, ${fmt(f.qty * f.price)} аласыз.`)
        : L(`Покупатель увидит ${fmt(f.price)} (−${discount(f)}%) и заплатит вам на кассе. Сервисного сбора на старте нет. Если разберут все, вы получите ${fmt(f.qty * f.price)}.`,
          `Сатып алушы ${fmt(f.price)} бағасын көреді (−${discount(f)}%) және сізге кассада төлейді. Бастапқыда сервистік алым жоқ. Барлығын алып кетсе, ${fmt(f.qty * f.price)} аласыз.`))
      : '';
  }

  $('#offer-form').addEventListener('input', updateSummary);

  $$('[data-step]').forEach((btn) => btn.addEventListener('click', () => {
    const input = $('#of-qty');
    input.value = Math.min(50, Math.max(1, (parseInt(input.value, 10) || 0) + Number(btn.dataset.step)));
    updateSummary();
  }));

  $('#offer-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = readForm();
    const err = $('#of-error');
    if (f.qty < 1 || f.qty > 50) return void (err.textContent = L('Количество — от 1 до 50 пакетов', 'Пакет саны — 1-ден 50-ге дейін'));
    if (f.price < 100) return void (err.textContent = L('Укажите цену пакета', 'Пакет бағасын көрсетіңіз'));
    if (f.oldPrice <= f.price) return void (err.textContent = L('Обычная стоимость должна быть больше цены пакета', 'Әдеттегі бағасы пакет бағасынан жоғары болуы керек'));
    const max = Store.maxVenuePrice(f.oldPrice);
    if (f.price > max) {
      return void (err.textContent = max > 0
        ? L(`Для покупателя пакет должен быть дешевле минимум на ${Math.round(CONFIG.minDiscount * 100)}% ${CONFIG.buyerFee ? ` (с учётом сбора ${fmt(CONFIG.buyerFee)})` : ''}. Поставьте цену до ${fmt(max)} или увеличьте обычную стоимость.`,
          `Сатып алушы үшін пакет кемінде ${Math.round(CONFIG.minDiscount * 100)}% арзан болуы керек${CONFIG.buyerFee ? ` (${fmt(CONFIG.buyerFee)} алымды қоса есептегенде)` : ''}. Бағаны ${fmt(max)} дейін қойыңыз немесе әдеттегі бағасын көбейтіңіз.`)
        : L('Обычная стоимость слишком маленькая для пакета', 'Пакет үшін әдеттегі бағасы тым аз'));
    }
    if (!f.pickupFrom || !f.pickupTo || f.pickupFrom >= f.pickupTo) return void (err.textContent = L('Время «до» должно быть позже времени «с»', 'Беру аяқталатын уақыт басталатын уақыттан кеш болуы керек'));
    if (!offerPhoto && !Store.photoUrl(Store.venue(venueId)?.photo)) {
      return void (err.textContent = L('Добавьте фото пакета (или фото заведения в профиле) — без фото покупатель не видит, что внутри', 'Пакет фотосын (немесе профильге мекеме фотосын) қосыңыз — фотосыз сатып алушы ішінде не барын көрмейді'));
    }

    err.textContent = '';
    try {
      await busy($('#of-submit'), L('Сохраняем…', 'Сақталуда…'),
        () => Store.saveOffer({ ...f, photo: offerPhoto, venueId, ...(editingId ? { id: editingId } : {}) }));
    } catch (ex) {
      err.textContent = ex.message === 'qty_below_booked'
        ? L(`Уже забронировано ${Store.bookedCount(Store.offer(editingId))} — меньше поставить нельзя`,
          `${Store.bookedCount(Store.offer(editingId))} пакет брондалып қойған — одан азын қоюға болмайды`)
        : errText(ex);
      return;
    }
    dialog.close();
    show();
    toast(editingId ? L('Сохранено', 'Сақталды') : L('Пакеты выставлены — покупатели их уже видят', 'Пакеттер ұсынылды — сатып алушылар оларды көріп тұр'));
  });

  dialog.addEventListener('click', (e) => {
    if (e.target === dialog || e.target.closest('[data-close]')) dialog.close();
  });
  $('#add-offer').addEventListener('click', () => openOfferForm());

  // ===== Данные заведения: название, тип, адрес, телефон =====
  const venueDialog = $('#venue-dialog');
  $('#vf-type').innerHTML = TYPES.map((t) => `<option value="${t}">${typeLabel(t)}</option>`).join('');

  function openVenueEdit(focus) {
    const v = Store.venue(venueId);
    if (!v) return;
    $('#vf-name').value = v.name || '';
    $('#vf-type').value = TYPES.includes(v.type) ? v.type : 'Другое';
    $('#vf-district').value = v.district || '';
    $('#vf-address').value = v.address || '';
    $('#vf-phone').value = v.phone || '';
    $('#vf-about').value = v.about || '';
    $('#vf-error').textContent = '';
    venueDialog.showModal();
    if (focus) $(focus).focus();
  }
  $('#edit-venue').addEventListener('click', () => openVenueEdit());
  $('#about-tip-btn').addEventListener('click', () => openVenueEdit('#vf-about'));
  venueDialog.addEventListener('click', (e) => {
    if (e.target === venueDialog || e.target.closest('[data-close-venue]')) venueDialog.close();
  });

  $('#venue-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const v = Store.venue(venueId);
    const error = $('#vf-error');
    error.textContent = '';
    const data = {
      name: $('#vf-name').value.trim().replace(/\s+/g, ' '),
      type: $('#vf-type').value,
      district: $('#vf-district').value.trim(),
      address: $('#vf-address').value.trim(),
      phone: Store.normalizePhone($('#vf-phone').value),
    };
    if (!data.name || !data.district || !data.address) { error.textContent = L('Заполните название, микрорайон и адрес', 'Атауын, шағын ауданын және мекенжайын толтырыңыз'); return; }
    if (!data.phone) { error.textContent = L('Укажите телефон для связи: 11 цифр, например +7 701 123 45 67', 'Байланыс телефонын көрсетіңіз: 11 цифр, мысалы +7 701 123 45 67'); return; }
    // «О себе» отправляем, только если изменили (так сохранение работает и до запуска venue_about.sql)
    const about = $('#vf-about').value.trim().replace(/\s+/g, ' ').slice(0, 120);
    if (about !== (v.about || '')) data.about = about || null;
    // Сменили тип — меняем и значок (если стоял значок прежнего типа)
    const oldDef = TYPE_DEFAULTS[v.type] || TYPE_DEFAULTS['Другое'];
    if (data.type !== v.type && (!v.emoji || v.emoji === oldDef.emoji)) data.emoji = (TYPE_DEFAULTS[data.type] || TYPE_DEFAULTS['Другое']).emoji;
    try {
      await busy($('[type=submit]', e.target), L('Сохраняем…', 'Сақтап жатырмыз…'), () => Store.saveVenue(venueId, data));
      venueDialog.close();
      renderDash();
      toast(L('Данные заведения сохранены', 'Мекеме деректері сақталды'));
    } catch (ex) {
      error.textContent = errText(ex);
    }
  });

  // ===== Отчёт для бухгалтерии: брони за месяц и выгрузка в Excel =====
  const MONTHS = L(
    ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'],
    ['Қаңтар', 'Ақпан', 'Наурыз', 'Сәуір', 'Мамыр', 'Маусым', 'Шілде', 'Тамыз', 'Қыркүйек', 'Қазан', 'Қараша', 'Желтоқсан']);
  const ddmm = (day) => `${day.slice(8, 10)}.${day.slice(5, 7)}`;
  const num = (n) => new Intl.NumberFormat('ru-RU').format(n);   // в таблице без «₸» — он в заголовке
  let reportVenue = null;
  let reportRows = [];

  // Список месяцев и первая загрузка — один раз после входа
  function ensureReport() {
    if (reportVenue === venueId) return;
    reportVenue = venueId;
    const now = new Date();
    const opts = [];
    for (let i = 0; i < 12; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const val = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      opts.push(`<option value="${val}">${MONTHS[d.getMonth()]} ${d.getFullYear()}</option>`);
    }
    $('#rp-month').innerHTML = opts.join('');
    loadReport();
  }

  async function loadReport() {
    const month = $('#rp-month').value;
    const vid = venueId;
    $('#rp-csv').disabled = true;
    $('#rp-body').innerHTML = `<div class="empty">${L('Загружаем отчёт…', 'Есеп жүктелуде…')}</div>`;
    try {
      const rows = await Store.report(vid, month);
      if (vid !== venueId || month !== $('#rp-month').value) return; // пока грузили, выбрали другой месяц
      reportRows = rows;
      renderReport();
    } catch (e) {
      if (month === $('#rp-month').value) $('#rp-body').innerHTML = `<div class="empty">${esc(errText(e))}</div>`;
    }
  }
  $('#rp-month').addEventListener('change', loadReport);

  function reportTotals(rows) {
    const picked = rows.filter((r) => r.status === 'picked');
    const revenue = picked.reduce((s, r) => s + r.price, 0);
    const full = picked.reduce((s, r) => s + r.oldPrice, 0);
    const count = (st) => rows.filter((r) => r.status === st).length;
    return { picked, packs: picked.reduce((s, r) => s + (r.qty || 1), 0), revenue, full, discount: full - revenue,
      noShow: count('no_show'), cancelled: count('cancelled'), waiting: count('booked') };
  }

  function renderReport() {
    $('#rp-csv').disabled = !reportRows.length;
    if (!reportRows.length) {
      $('#rp-body').innerHTML = `<div class="empty">${L('В этом месяце броней не было.', 'Бұл айда бронь болған жоқ.')}</div>`;
      return;
    }
    const t = reportTotals(reportRows);
    const lines = t.picked.map((r) => `
          <tr><td>${ddmm(r.day)}</td><td class="rp-time">${r.pickedAt ? time(r.pickedAt) : ''}</td><td>${esc(r.code)}${(r.qty || 1) > 1 ? ` ×${r.qty}` : ''}</td>
            <td class="num">${num(r.oldPrice)}</td><td class="num">${num(r.price)}</td><td class="num">−${num(r.oldPrice - r.price)}</td></tr>`).join('');
    $('#rp-body').innerHTML = `
      <div class="stats stats--report">
        <div class="stat"><b>${t.packs}</b><span>${L('пакетов выдано', 'пакет берілді')}</span></div>
        <div class="stat"><b>${fmt(t.revenue)}</b><span>${L('выручка по вашим ценам', 'сіздің бағаңызбен түсім')}</span></div>
        <div class="stat"><b>${fmt(t.full)}</b><span>${L('по обычным ценам', 'әдеттегі бағамен')}</span></div>
        <div class="stat"><b>${fmt(t.discount)}</b><span>${L('скидка «Bereke Box»', '«Bereke Box» жеңілдігі')}</span></div>
      </div>
      <p class="hint">${L(`Не пришли: ${t.noShow} · отменены: ${t.cancelled}`, `Келмегендер: ${t.noShow} · бас тартылғандар: ${t.cancelled}`)}${t.waiting ? L(` · ждут выдачи: ${t.waiting}`, ` · беруді күтуде: ${t.waiting}`) : ''}. ${L('В выручку они не входят.', 'Олар түсімге кірмейді.')}</p>
      ${t.picked.length ? `<div class="rp-table"><table>
        <thead><tr><th>${L('Дата', 'Күні')}</th><th class="rp-time">${L('Выдан', 'Берілді')}</th><th>${L('Код', 'Код')}</th>
          <th class="num">${L('Обычная', 'Әдеттегі')}, ₸</th><th class="num">${L('Цена', 'Баға')}, ₸</th><th class="num">${L('Скидка', 'Жеңілдік')}, ₸</th></tr></thead>
        <tbody>${lines}</tbody>
        <tfoot><tr><td>${L('Итого', 'Барлығы')}</td><td class="rp-time"></td><td></td><td class="num">${num(t.full)}</td><td class="num">${num(t.revenue)}</td><td class="num">−${num(t.discount)}</td></tr></tfoot>
      </table></div>` : ''}`;
  }

  // CSV для Excel: точка с запятой и BOM — русский Excel откроет сразу, без кракозябр
  $('#rp-csv').addEventListener('click', () => {
    const month = $('#rp-month').value;
    const t = reportTotals(reportRows);
    const cell = (v) => { const s = String(v == null ? '' : v); return /[;"\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    const head = L(
      ['Дата', 'Время выдачи', 'Код брони', 'Статус', 'Что в пакете', 'Пакетов', 'Обычная стоимость, ₸', 'Цена, ₸', 'Скидка Bereke Box, ₸'],
      ['Күні', 'Берілген уақыты', 'Бронь коды', 'Мәртебесі', 'Пакетте не бар', 'Пакет саны', 'Әдеттегі құны, ₸', 'Бағасы, ₸', 'Bereke Box жеңілдігі, ₸']);
    const body = reportRows.map((r) => [
      `${ddmm(r.day)}.${r.day.slice(0, 4)}`, r.pickedAt ? time(r.pickedAt) : '', r.code,
      (STATUS[r.status] || [r.status])[0], (CATEGORIES[r.category] || {}).label || '', r.qty || 1,
      r.oldPrice, r.price, r.status === 'picked' ? r.oldPrice - r.price : 0]);
    const total = [L('Итого выдано', 'Барлығы берілді'), '', '', '', '', t.packs, t.full, t.revenue, t.discount];
    const csv = '\ufeff' + [head, ...body, [], total].map((row) => row.map(cell).join(';')).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = `bereke-box-${month}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });

  // ===== Переключение экранов =====
  function show() {
    const s = Store.session();
    venueId = s && s.venueId && Store.venue(s.venueId) ? s.venueId : null;
    $('#login').hidden = !!venueId;
    $('#dash').hidden = !venueId;
    if (venueId) renderDash(); else renderLogin();
  }

  // Новая бронь в другой вкладке — сразу видна здесь
  let knownBookings = new Set();
  function rememberBookings() {
    knownBookings = new Set(venueId && Store.venue(venueId) ? Store.bookingsOf(venueId).map((b) => b.id) : []);
  }

  Store.subscribe(() => {
    if (venueId && Store.venue(venueId)) {
      const fresh = Store.bookingsOf(venueId).filter((b) => !knownBookings.has(b.id));
      if (fresh.length) toast(L(`Новая бронь: ${fresh[0].code}, ${fresh[0].name}`, `Жаңа бронь: ${fresh[0].code}, ${fresh[0].name}`));
    }
    rememberBookings();
    show();
  });

  // Раз в минуту перерисовываем брони: после окончания выдачи появится «Не пришёл»
  setInterval(() => { if (venueId && Store.venue(venueId)) renderBookings(Store.bookingsOf(venueId)); }, 60000);

  // ===== Старт =====
  if (LIVE) document.body.classList.add('is-live');
  Store.start('partner')
    .then(() => { show(); rememberBookings(); })
    .catch(() => {
      $('#login').hidden = false;
      $('#lg-error').textContent = L('Не удалось связаться с сервером. Проверьте интернет и обновите страницу.', 'Сервермен байланысу мүмкін болмады. Интернетті тексеріп, бетті жаңартыңыз.');
    });
})();
