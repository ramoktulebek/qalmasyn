// Панель заведения: вход, пакеты на сегодня, выдача по коду, статистика
(function () {
  const { $, $$, fmt, esc, time, discount, toast } = UI;
  const { CATEGORIES, TYPES, TYPE_DEFAULTS, CONFIG } = Store;
  const LIVE = Store.mode === 'live';

  let venueId = null;
  let lookupId = null;   // найденная по коду бронь
  let editingId = null;  // редактируемый пакет

  const ERRORS = {
    bad_login: LIVE ? 'Неверная почта или пароль' : 'Неверный PIN',
    email_not_confirmed: 'Почта не подтверждена. Откройте письмо от Bereke Box и нажмите ссылку',
    email_taken: 'Эта почта уже зарегистрирована. Войдите в форме выше',
    weak_password: 'Пароль слишком простой: минимум 8 символов',
    network: 'Нет связи с сервером. Проверьте интернет',
    discount_too_small: `Для покупателя пакет должен быть дешевле минимум на ${Math.round(CONFIG.minDiscount * 100)}%`,
    qty_below_booked: 'Уже есть брони — меньше этого количества поставить нельзя',
    has_bookings: 'На эти пакеты уже есть брони. Можно уменьшить количество через «Изменить».',
    not_allowed: 'С этой бронью так нельзя: она уже отменена или выдана',
    too_early: 'Время выдачи ещё не закончилось — клиент может успеть прийти',
    bad_image: 'Не получилось открыть фото. Выберите снимок в формате JPG или PNG',
    too_big: 'Фото не поместилось. Попробуйте другое',
  };
  const errText = (e, fallback) => ERRORS[e && e.message] || fallback || 'Что-то пошло не так. Попробуйте ещё раз';

  // Кнопка «занята», пока ждём сервер
  async function busy(btn, label, fn) {
    const old = btn.textContent;
    btn.disabled = true;
    btn.textContent = label;
    try { return await fn(); } finally { btn.disabled = false; btn.textContent = old; }
  }

  // ===== Вход и регистрация =====
  $$('[data-only]').forEach((el) => { el.hidden = el.dataset.only !== Store.mode; });
  $('#rg-type').innerHTML = TYPES.map((t) => `<option>${t}</option>`).join('');

  function renderLogin() {
    if (LIVE) return;
    $('#lg-venue').innerHTML = Store.venues()
      .map((v) => `<option value="${v.id}">${v.emoji} ${esc(v.name)}</option>`).join('');
    $('#lg-pin-hint').textContent = `В демо у всех заведений PIN ${CONFIG.demoPin}`;
  }

  $('#login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const error = $('#lg-error');
    error.textContent = '';
    const creds = LIVE
      ? { email: $('#lg-email').value.trim(), password: $('#lg-password').value }
      : { venueId: $('#lg-venue').value, pin: $('#lg-pin').value };
    if (LIVE && (!creds.email || !creds.password)) { error.textContent = 'Введите почту и пароль'; return; }
    try {
      await busy($('[type=submit]', e.target), 'Входим…', () => Store.login(creds));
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
    if (!data.name || !data.district || !data.address) { error.textContent = 'Заполните название, микрорайон и адрес'; return; }
    if (!data.phone) { error.textContent = 'Укажите телефон для связи: 11 цифр, например +7 701 123 45 67'; return; }
    if (LIVE) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) { error.textContent = 'Проверьте почту'; return; }
      if (data.password.length < 8) { error.textContent = 'Пароль — минимум 8 символов'; return; }
    }
    if (!$('#rg-consent').checked) { error.textContent = 'Отметьте согласие с условиями'; return; }
    try {
      const r = await busy($('[type=submit]', e.target), 'Подключаем…', () => Store.register(data));
      $('#reg-form').reset();
      if (r && r.needsConfirm) {
        $('#reg-done').hidden = false;
        $('#reg-done').innerHTML = `<b>Почти готово!</b> Мы отправили письмо на ${esc(data.email)}. Откройте его, нажмите ссылку и войдите здесь.`;
        return;
      }
      enter();
      if (Store.session()?.active) {
        toast('Заведение подключено! Теперь выставьте пакеты');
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
      $('#point-error').textContent = 'Не удалось загрузить карту. Проверьте интернет';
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
    const L = window.L;
    if (pointMarker) { pointMarker.setLatLng(ll); return; }
    pointMarker = L.marker(ll, {
      draggable: true,
      icon: L.divIcon({ className: '', html: '<div class="pin is-active"><span>✓</span></div>', iconSize: [40, 40], iconAnchor: [20, 48] }),
    }).addTo(pointMap);
  }

  $('#point-save').addEventListener('click', async () => {
    const error = $('#point-error');
    if (!pointMarker) { error.textContent = 'Нажмите на карте, где находится заведение'; return; }
    const { lat, lng } = pointMarker.getLatLng();
    if (!Maps.valid(lat, lng)) { error.textContent = 'Точка должна быть в Мангистауской области'; return; }
    const btn = $('#point-save');
    btn.disabled = true;
    error.textContent = '';
    try {
      await Store.saveVenue(venueId, { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) });
      pointSheet.close();
      toast('Точка сохранена — покупатели увидят вас на карте');
      renderDash();
    } catch (err) {
      error.textContent = err.message === 'network'
        ? 'Нет связи с сервером. Проверьте интернет'
        : 'Не получилось сохранить точку. Обновите страницу и попробуйте ещё раз';
    } finally {
      btn.disabled = false;
    }
  });

  pointSheet.addEventListener('click', (e) => {
    if (e.target === pointSheet || e.target.closest('[data-close-point]')) pointSheet.close();
  });

  $('#logout').addEventListener('click', async () => {
    lookupId = null;
    await Store.logout();
    show();
  });

  // ===== Кабинет =====
  function renderDash() {
    const v = Store.venue(venueId);
    const isActive = Store.session()?.active !== false;
    $('#pending').hidden = isActive;
    const wa = ((window.QALMASYN_CONFIG || {}).adminWhatsapp || '').replace(/\D/g, '');
    $('#pending-wa').hidden = !wa;
    if (wa) {
      const text = `Здравствуйте! Зарегистрировал заведение «${v.name}» (${v.address}) в Bereke Box. Прошу подключить.`;
      $('#pending-wa').href = `https://wa.me/${wa}?text=${encodeURIComponent(text)}`;
    }
    $('#add-offer').disabled = !isActive;
    const pic = Store.photoUrl(v.photo);
    $('#vb-pic').innerHTML = pic ? `<img src="${esc(pic)}" alt="">` : esc(v.emoji);
    $('#vb-emoji').classList.toggle('has-photo', !!pic);
    $('#photo-tip').hidden = !!pic;
    $('#vb-name').textContent = v.name;
    $('#vb-meta').textContent = `${v.type} · ${v.address}`;
    const pt = Maps.pointOf(v);
    $('#map-tip').hidden = !!(pt && !pt.approx);

    const offers = Store.offersOf(venueId);
    const bookings = Store.bookingsOf(venueId);
    const active = bookings.filter((b) => b.status !== 'cancelled');
    const picked = bookings.filter((b) => b.status === 'picked');
    const revenue = picked.reduce((sum, b) => sum + (Store.offer(b.offerId)?.price || 0), 0);
    const total = offers.reduce((sum, o) => sum + o.qty, 0);

    $('#stats').innerHTML = `
      <div class="stat"><b>${total}</b><span>пакетов выставлено</span></div>
      <div class="stat"><b>${active.length}</b><span>забронировано</span></div>
      <div class="stat"><b>${picked.length}</b><span>выдано</span></div>
      <div class="stat"><b>${fmt(revenue)}</b><span>ваша выручка</span>
        <small>комиссия 0% — все деньги ваши</small></div>`;

    renderOffers(offers);
    renderBookings(bookings);
    renderLookup();
  }

  function renderOffers(offers) {
    $('#offer-list').innerHTML = offers.length ? offers.map((o) => {
      const cat = CATEGORIES[o.category];
      const booked = Store.bookedCount(o);
      return `
        <div class="rowitem">
          <div class="rowitem__main">
            <div class="rowitem__title">${cat.emoji} ${cat.label} — ${booked} из ${o.qty} забронировано</div>
            <div class="rowitem__meta">Выдача ${o.pickupFrom}–${o.pickupTo} · ваша цена ${fmt(o.price)} · покупатель видит ${fmt(Store.buyerPrice(o))} вместо ${fmt(o.oldPrice)} (−${discount(o)}%)</div>
            ${o.description ? `<div class="rowitem__meta">${esc(o.description)}</div>` : ''}
          </div>
          <div class="rowitem__actions">
            <button class="btn btn--light btn--tiny" data-edit="${o.id}">Изменить</button>
            <button class="btn btn--danger btn--tiny" data-remove="${o.id}">Снять</button>
          </div>
        </div>`;
    }).join('') : '<div class="empty">Сегодня пакетов нет. Нажмите «Выставить пакеты», когда поймёте, что останется к вечеру.</div>';
  }

  const STATUS = {
    booked: ['Ждёт выдачи', 'pill--warn'],
    picked: ['Выдан', 'pill--done'],
    no_show: ['Не пришёл', 'pill--muted'],
    cancelled: ['Отменена', 'pill--muted'],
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
            <div class="rowitem__title">${b.code} · ${esc(b.name)}</div>
            <div class="rowitem__meta">${esc(b.phone)} · ${o ? CATEGORIES[o.category].label + ', ' + fmt(o.price) : ''} · бронь в ${time(b.createdAt)}</div>
          </div>
          <div class="rowitem__actions">
            <span class="pill ${cls}">${label}</span>
            ${b.status === 'booked' ? `<button class="btn btn--tiny" data-pick="${b.id}">Выдать</button>` : ''}
            ${late ? `<button class="btn btn--light btn--tiny" data-noshow="${b.id}">Не пришёл</button>` : ''}
          </div>
        </div>`;
    }).join('') : '<div class="empty">Пока никто не забронировал. Брони появятся здесь сразу.</div>';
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
      el.innerHTML = `<div class="result result--bad"><b>Бронь не найдена</b>
        <span class="hint">Проверьте 3 цифры кода${input ? ` (вы ввели «${esc(input)}»)` : ''}. Брони других заведений здесь не видны.</span></div>`;
      return;
    }
    const b = Store.booking(lookupId);
    if (!b) { lookupId = null; el.innerHTML = ''; return; } // бронь пропала (новый день, сброс демо)
    const o = Store.offer(b.offerId);
    const info = `
      <div class="kv">
        <div><span>Клиент</span><b>${esc(b.name)}, ${esc(b.phone)}</b></div>
        <div><span>Пакет</span><b>${o ? CATEGORIES[o.category].label : '—'}</b></div>
        <div><span>Получить оплату</span><b>${o ? fmt(o.price) : '—'}</b></div>
      </div>`;
    if (b.status === 'booked') {
      el.innerHTML = `<div class="result result--ok"><b>✅ ${b.code} — бронь действительна</b>${info}
        <button class="btn btn--block" data-pick="${b.id}">Оплачено, выдать пакет</button></div>`;
    } else if (b.status === 'no_show') {
      el.innerHTML = `<div class="result result--ok"><b>⏰ ${b.code} — отмечен «Не пришёл», но бронь можно выдать</b>${info}
        <button class="btn btn--block" data-pick="${b.id}">Оплачено, выдать пакет</button></div>`;
    } else if (b.status === 'picked') {
      el.innerHTML = `<div class="result result--bad"><b>⚠️ ${b.code} — уже выдан в ${time(b.pickedAt)}</b>${info}</div>`;
    } else {
      el.innerHTML = `<div class="result result--bad"><b>✖ ${b.code} — клиент отменил бронь</b>${info}</div>`;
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
      if (!confirm(`${b.code}, ${b.name}: клиент не пришёл за пакетом?

После ${CONFIG.maxNoShows || 2} неявок номер ${b.phone} больше не сможет бронировать.`)) return;
      noshow.disabled = true;
      try {
        await Store.markNoShow(b.id);
        toast(`${b.code}: отмечено «Не пришёл». Пакет можно продать как обычно`);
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
        toast(`${b.code} выдан`);
        show();
      } catch (ex) {
        pick.disabled = false;
        toast(errText(ex));
      }
    }
    if (edit) openOfferForm(edit.dataset.edit);
    if (remove) {
      const o = Store.offer(remove.dataset.remove);
      if (Store.bookedCount(o)) {
        toast('На эти пакеты уже есть брони. Можно уменьшить количество через «Изменить».');
        return;
      }
      if (!confirm('Снять пакеты с продажи?')) return;
      try { await Store.removeOffer(o.id); toast('Пакеты сняты'); show(); } catch (ex) { toast(errText(ex)); }
    }
  });

  // ===== Фото заведения =====
  async function setVenuePhoto(input) {
    const file = input.files[0];
    input.value = '';
    if (!file) return;
    toast('Загружаем фото…');
    try {
      const photo = await Store.uploadPhoto(venueId, file);
      await Store.saveVenue(venueId, { photo });
      toast('Фото сохранено — покупатели его уже видят');
      show();
    } catch (ex) {
      toast(errText(ex, 'Не получилось загрузить фото. Проверьте интернет'));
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
    $('#of-photo-btn').textContent = url ? 'Заменить' : 'Добавить фото';
    $('#of-photo-remove').hidden = !url;
  }

  $('#of-file').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    const btn = $('#of-photo-btn');
    btn.textContent = 'Загружаем…';
    $('#of-submit').disabled = true;
    try {
      offerPhoto = await Store.uploadPhoto(venueId, file);
      $('#of-error').textContent = '';
    } catch (ex) {
      $('#of-error').textContent = errText(ex, 'Не получилось загрузить фото. Проверьте интернет');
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
    $('#of-title').textContent = o ? 'Изменить пакеты' : 'Выставить пакеты';
    $('#of-submit').textContent = o ? 'Сохранить' : 'Выставить';
    $('#of-category').value = src.category;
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
      ? (max > 0 ? `Не больше ${fmt(max)}, чтобы скидка для покупателя была от ${Math.round(CONFIG.minDiscount * 100)}%` : 'Слишком маленькая обычная стоимость')
      : '';
    $('#of-summary').textContent = f.qty > 0 && f.price > 0 && f.oldPrice > 0
      ? (CONFIG.buyerFee
        ? `Покупатель увидит ${fmt(Store.buyerPrice(f))} (−${discount(f)}%): ${fmt(f.price)} заплатит вам на кассе и ${fmt(CONFIG.buyerFee)} — сбор сервиса. Если разберут все, вы получите ${fmt(f.qty * f.price)}.`
        : `Покупатель увидит ${fmt(f.price)} (−${discount(f)}%) и заплатит вам на кассе. Сервисного сбора на старте нет. Если разберут все, вы получите ${fmt(f.qty * f.price)}.`)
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
    if (f.qty < 1 || f.qty > 50) return void (err.textContent = 'Количество — от 1 до 50 пакетов');
    if (f.price < 100) return void (err.textContent = 'Укажите цену пакета');
    if (f.oldPrice <= f.price) return void (err.textContent = 'Обычная стоимость должна быть больше цены пакета');
    const max = Store.maxVenuePrice(f.oldPrice);
    if (f.price > max) {
      return void (err.textContent = max > 0
        ? `Для покупателя пакет должен быть дешевле минимум на ${Math.round(CONFIG.minDiscount * 100)}% ${CONFIG.buyerFee ? ` (с учётом сбора ${fmt(CONFIG.buyerFee)})` : ''}. Поставьте цену до ${fmt(max)} или увеличьте обычную стоимость.`
        : 'Обычная стоимость слишком маленькая для пакета');
    }
    if (!f.pickupFrom || !f.pickupTo || f.pickupFrom >= f.pickupTo) return void (err.textContent = 'Время «до» должно быть позже времени «с»');
    if (!offerPhoto && !Store.photoUrl(Store.venue(venueId)?.photo)) {
      return void (err.textContent = 'Добавьте фото пакета (или фото заведения в профиле) — без фото покупатель не видит, что внутри');
    }

    err.textContent = '';
    try {
      await busy($('#of-submit'), 'Сохраняем…',
        () => Store.saveOffer({ ...f, photo: offerPhoto, venueId, ...(editingId ? { id: editingId } : {}) }));
    } catch (ex) {
      err.textContent = ex.message === 'qty_below_booked'
        ? `Уже забронировано ${Store.bookedCount(Store.offer(editingId))} — меньше поставить нельзя`
        : errText(ex);
      return;
    }
    dialog.close();
    show();
    toast(editingId ? 'Сохранено' : 'Пакеты выставлены — покупатели их уже видят');
  });

  dialog.addEventListener('click', (e) => {
    if (e.target === dialog || e.target.closest('[data-close]')) dialog.close();
  });
  $('#add-offer').addEventListener('click', () => openOfferForm());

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
      if (fresh.length) toast(`Новая бронь: ${fresh[0].code}, ${fresh[0].name}`);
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
      $('#lg-error').textContent = 'Не удалось связаться с сервером. Проверьте интернет и обновите страницу.';
    });
})();
