// Карта Актау: общая часть для покупателя и панели заведения.
// Библиотека Leaflet и подложка OpenStreetMap подгружаются только при первом открытии карты.
(function () {
  const AKTAU = [43.6540, 51.1600];
  const BOUNDS = { latMin: 41, latMax: 46, lngMin: 49, lngMax: 56 };   // Мангистауская область

  // Примерные центры микрорайонов (по OpenStreetMap). Нужны, пока заведение не отметило точку само.
  const DISTRICTS = {
    1: [43.6312, 51.1823],
    2: [43.6394, 51.1688],
    3: [43.6377, 51.1799],
    4: [43.6328, 51.1672],
    5: [43.6402, 51.1607],
    6: [43.6422, 51.167],
    8: [43.6466, 51.162],
    9: [43.6489, 51.1528],
    10: [43.6513, 51.1602],
    11: [43.6566, 51.1551],
    12: [43.6611, 51.1503],
    13: [43.6652, 51.1416],
    14: [43.6512, 51.146],
    15: [43.6591, 51.1384],
    16: [43.6701, 51.1529],
    17: [43.671, 51.1437],
    18: [43.6776, 51.1456],
    19: [43.6773, 51.1558],
    21: [43.645, 51.1833],
    22: [43.6468, 51.1747],
    23: [43.6519, 51.1737],
    24: [43.6561, 51.1694],
    25: [43.6586, 51.1619],
    26: [43.6615, 51.1663],
    27: [43.6665, 51.1608],
    28: [43.6709, 51.1657],
    29: [43.6712, 51.1712],
    30: [43.6802, 51.1625],
    31: [43.6793, 51.1753],
    32: [43.6854, 51.1657],
    33: [43.6861, 51.1575],
    34: [43.6886, 51.1647],
    35: [43.6927, 51.1736],
  };

  // Небольшой сдвиг, чтобы заведения одного микрорайона не легли в одну точку
  function jitter(id) {
    let h = 0;
    for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) | 0;
    return [((h & 0xff) / 255 - 0.5) * 0.004, (((h >> 8) & 0xff) / 255 - 0.5) * 0.004];
  }

  const valid = (lat, lng) => Number.isFinite(lat) && Number.isFinite(lng)
    && lat >= BOUNDS.latMin && lat <= BOUNDS.latMax && lng >= BOUNDS.lngMin && lng <= BOUNDS.lngMax;

  // Точка заведения: своя (точная) или центр микрорайона (примерная)
  function pointOf(v) {
    if (valid(v.lat, v.lng)) return { lat: v.lat, lng: v.lng, approx: false };
    const m = `${v.district || ''} ${v.address || ''}`.match(/(\d{1,2})\s*[А-Яа-яA-Za-z]?\s*(мкр|микр|шағын|ш\.а)/i)
      || String(v.district || '').match(/^\s*(\d{1,2})\b/);
    const c = m && DISTRICTS[Number(m[1])];
    if (!c) return null;
    const [dy, dx] = jitter(v.id);
    return { lat: c[0] + dy, lng: c[1] + dx, approx: true };
  }

  // Leaflet при загрузке называет себя window.L — это имя уже занято переводом (lang.js).
  // Поэтому библиотеку карты держим здесь, а window.L возвращаем переводу (noConflict).
  let leaflet = null;
  const isLeaflet = (x) => !!x && typeof x.map === 'function';
  let loading;
  function load() {
    if (leaflet) return Promise.resolve(leaflet);
    if (isLeaflet(window.L)) { leaflet = window.L; return Promise.resolve(leaflet); }
    if (loading) return loading;
    loading = new Promise((resolve, reject) => {
      const css = document.createElement('link');
      css.rel = 'stylesheet';
      css.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
      css.integrity = 'sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=';
      css.crossOrigin = '';
      document.head.append(css);
      const js = document.createElement('script');
      js.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
      js.integrity = 'sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=';
      js.crossOrigin = '';
      js.onload = () => {
        const lib = window.L;
        leaflet = typeof lib.noConflict === 'function' ? lib.noConflict() : lib;
        resolve(leaflet);
      };
      js.onerror = () => { loading = null; reject(new Error('map_load')); };
      document.head.append(js);
    });
    return loading;
  }

  function create(el, center = AKTAU, zoom = 13, opts = {}) {
    const L = leaflet;
    const map = L.map(el, { zoomControl: true, attributionControl: true, ...opts }).setView(center, zoom);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
    }).addTo(map);
    return map;
  }

  window.Maps = { AKTAU, DISTRICTS, pointOf, valid, load, create, lib: () => leaflet };
})();
