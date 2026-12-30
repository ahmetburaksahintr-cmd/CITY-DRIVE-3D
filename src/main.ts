import * as Cesium from 'cesium';
import 'cesium/Build/Cesium/Widgets/widgets.css';
import './styles.css';
import { CARS, PAINTS, SHAPE_NAMES, getCar, getPaint, withPaint, type CarSpec, type ShapeId } from './cars';
import {
  createCarState,
  stepCar,
  estimatePerf,
  DEFAULT_CALIB,
  type CarInput,
  type CarState,
} from './physics';
import { CityManager } from './city';
import { InputManager, type DriveInput } from './input';
import { WEATHERS, getWeather, RainOverlay, type WeatherId } from './weather';
import { Cockpit } from './cockpit';

function el<T extends HTMLElement>(id: string): T {
  const e = document.getElementById(id);
  if (!e) throw new Error('Eksik öğe: ' + id);
  return e as T;
}

type Quality = 'low' | 'medium' | 'high';
type TimeId = 'dawn' | 'morning' | 'noon' | 'afternoon' | 'evening' | 'sunset' | 'night';
type ImageryId = 'sat' | 'hybrid' | 'map';

interface Calib {
  steerRate: number;
  steerReturn: number;
  assist: number;
  speedSens: number;
}

interface Settings {
  carId: string;
  quality: Quality;
  time: TimeId;
  weather: WeatherId;
  imagery: ImageryId;
  /** Araç başına seçilen boya (yoksa aracın kendi rengi). */
  paints: Record<string, string>;
  calib: Calib;
}

interface GameLocation {
  lon: number;
  lat: number;
  label: string;
}

const QUALITY: Record<
  Quality,
  { label: string; radius: number; maxBuildings: number; resolution: number; fxaa: boolean; shadows: boolean; sse: number; bloom: boolean }
> = {
  low: { label: 'Düşük', radius: 320, maxBuildings: 420, resolution: 0.7, fxaa: false, shadows: false, sse: 4, bloom: false },
  medium: { label: 'Orta', radius: 480, maxBuildings: 900, resolution: 0.9, fxaa: true, shadows: true, sse: 2, bloom: false },
  high: { label: 'Yüksek', radius: 650, maxBuildings: 1700, resolution: 1.0, fxaa: true, shadows: true, sse: 1.3, bloom: true },
};

interface TimeInfo {
  id: TimeId;
  label: string;
  hour: number;
  night: boolean;
}

const TIMES: TimeInfo[] = [
  { id: 'dawn', label: 'Sabaha Karşı', hour: 5.1, night: false },
  { id: 'morning', label: 'Sabah', hour: 7.6, night: false },
  { id: 'noon', label: 'Öğle', hour: 12.6, night: false },
  { id: 'afternoon', label: 'Öğleden Sonra', hour: 15.8, night: false },
  { id: 'evening', label: 'Akşamüstü', hour: 18.2, night: false },
  { id: 'sunset', label: 'Gün Batımı', hour: 19.7, night: false },
  { id: 'night', label: 'Gece', hour: 23.2, night: true },
];

const IMAGERY: { id: ImageryId; label: string }[] = [
  { id: 'hybrid', label: 'Uydu + Harita' },
  { id: 'sat', label: 'Uydu' },
  { id: 'map', label: 'Sokak Haritası' },
];

const CALIB_DEFS: {
  key: keyof Calib;
  label: string;
  min: number;
  max: number;
  step: number;
  fmt: (v: number) => string;
  desc: string;
}[] = [
  { key: 'steerRate', label: 'Direksiyon hızı', min: 1.0, max: 4.5, step: 0.1, fmt: (v) => v.toFixed(1), desc: 'Tuşa basınca direksiyonun tam kilide ulaşma hızı. Düşük = daha yumuşak.' },
  { key: 'steerReturn', label: 'Kendine toplama', min: 1.5, max: 9, step: 0.1, fmt: (v) => v.toFixed(1), desc: 'Tuşu bırakınca direksiyonun düzelme hızı. Yüksek = daha çabuk düzelir.' },
  { key: 'assist', label: 'Dönüş yardımı', min: 0, max: 1, step: 0.05, fmt: (v) => Math.round(v * 100) + '%', desc: 'Aracı direksiyonun istediği yöne çeker, savrulmayı azaltır. Klavye için %50-70 önerilir.' },
  { key: 'speedSens', label: 'Hız hassasiyeti', min: 0.3, max: 1.9, step: 0.05, fmt: (v) => v.toFixed(2), desc: 'Yüksek hızda direksiyonun ne kadar kısılacağı. Yüksek = yüksek hızda daha sakin.' },
];

const PRESETS: GameLocation[] = [
  { label: 'İstanbul', lat: 41.0082, lon: 28.9784 },
  { label: 'Ankara', lat: 39.9334, lon: 32.8597 },
  { label: 'İzmir', lat: 38.4237, lon: 27.1428 },
  { label: 'Bursa', lat: 40.1885, lon: 29.061 },
  { label: 'Antalya', lat: 36.8969, lon: 30.7133 },
  { label: 'Trabzon', lat: 41.0027, lon: 39.7168 },
  { label: 'Kapadokya', lat: 38.6431, lon: 34.8289 },
  { label: 'Londra', lat: 51.5074, lon: -0.1278 },
  { label: 'New York', lat: 40.758, lon: -73.9855 },
  { label: 'Paris', lat: 48.8566, lon: 2.3522 },
  { label: 'Tokyo', lat: 35.6762, lon: 139.6503 },
  { label: 'Dubai', lat: 25.1972, lon: 55.2744 },
  { label: 'Roma', lat: 41.8902, lon: 12.4922 },
  { label: 'Barselona', lat: 41.4036, lon: 2.1744 },
  { label: 'Berlin', lat: 52.5163, lon: 13.3777 },
  { label: 'Amsterdam', lat: 52.3731, lon: 4.8922 },
  { label: 'Moskova', lat: 55.7539, lon: 37.6208 },
  { label: 'Sidney', lat: -33.8568, lon: 151.2153 },
  { label: 'Los Angeles', lat: 34.0195, lon: -118.4912 },
  { label: 'Toronto', lat: 43.6532, lon: -79.3832 },
];

const CAM_DIST = [6.2, 9.8, 15.5];
const CAM_HEIGHT = [2.4, 3.6, 5.6];
const CAM_NAMES = ['Takip', 'Kokpit', 'Kaput', 'Tur'];
/** Kokpit kamerasının sürücü gözü yüksekliği (m), gövde tipine göre. */
const EYE_HEIGHT: Record<ShapeId, number> = { coupe: 1.04, muscle: 1.0, suv: 1.45, sedan: 1.12, hatch: 1.3 };
const COCKPIT_MODE = 1;
const DIST_NAMES = ['Yakın', 'Normal', 'Uzak'];
const STORAGE_KEY = 'citydrive3d.settings.v2';

const state = {
  viewer: null as Cesium.Viewer | null,
  layers: null as { sat: Cesium.ImageryLayer; labels: Cesium.ImageryLayer; osm: Cesium.ImageryLayer } | null,
  city: null as CityManager | null,
  input: null as InputManager | null,
  rain: null as RainOverlay | null,
  cockpit: null as Cockpit | null,
  trip: { dist: 0, top: 0, time: 0 },
  prevShiftTimer: 0,
  prevGear: 1,
  shiftFlash: { dir: 0, t: -1e9 },
  settings: {
    carId: 'teal',
    quality: 'medium',
    time: 'evening',
    weather: 'clear',
    imagery: 'hybrid',
    paints: {},
    calib: { ...DEFAULT_CALIB },
  } as Settings,
  location: { ...PRESETS[0] } as GameLocation,
  spec: getCar('teal'),
  car: null as CarState | null,
  carEntity: null as Cesium.Entity | null,
  running: false,
  paused: false,
  helpOpen: false,
  camMode: 0,
  camDist: 1,
  orbit: 0,
  pendingUp: 0,
  pendingDown: 0,
  frames: 0,
  fpsTime: 0,
  lastStreamCheck: 0,
  lastT: 0,
  perfCache: new Map<string, { zeroTo100: number; topSpeed: number }>(),
};

/* ---------------------------------------------------------------- ayarlar */

function loadSettings(): void {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const s = JSON.parse(raw) as Partial<Settings>;
    if (s.carId && CARS.some((c) => c.id === s.carId)) state.settings.carId = s.carId;
    if (s.quality && s.quality in QUALITY) state.settings.quality = s.quality;
    if (s.time && TIMES.some((t) => t.id === s.time)) state.settings.time = s.time;
    if (s.weather && WEATHERS.some((w) => w.id === s.weather)) state.settings.weather = s.weather;
    if (s.imagery && IMAGERY.some((i) => i.id === s.imagery)) state.settings.imagery = s.imagery;
    if (s.paints && typeof s.paints === 'object') {
      for (const [car, paint] of Object.entries(s.paints)) {
        if (CARS.some((c) => c.id === car) && PAINTS.some((p) => p.id === paint)) state.settings.paints[car] = paint;
      }
    }
    if (s.calib && typeof s.calib === 'object') {
      for (const d of CALIB_DEFS) {
        const v = (s.calib as Partial<Calib>)[d.key];
        if (typeof v === 'number' && Number.isFinite(v)) state.settings.calib[d.key] = Math.max(d.min, Math.min(d.max, v));
      }
    }
  } catch {
    /* yoksay */
  }
}

function saveSettings(): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.settings));
  } catch {
    /* yoksay */
  }
}

/** Seçili aracın boyası uygulanmış güncel tanımı. */
function specFor(id: string): CarSpec {
  const base = getCar(id);
  return withPaint(base, state.settings.paints[id] ?? base.paintId);
}

function carLabel(spec: CarSpec): string {
  return `${spec.name} · ${getPaint(spec.paintId).name}`;
}

function perfOf(spec: CarSpec): { zeroTo100: number; topSpeed: number } {
  let p = state.perfCache.get(spec.id);
  if (!p) {
    p = estimatePerf(spec);
    state.perfCache.set(spec.id, p);
  }
  return p;
}

/* -------------------------------------------------------------------- HUD */

let toastTimer = 0;
function toast(text: string, kind: 'info' | 'ok' | 'error' = 'info', sticky = false): void {
  const t = el('toast');
  el('toast-text').textContent = text;
  t.className = 'toast show ' + kind + (sticky ? ' loading' : '');
  window.clearTimeout(toastTimer);
  if (!sticky) toastTimer = window.setTimeout(() => t.classList.remove('show'), 2600);
}

function setStatus(text: string): void {
  el('hud-status').textContent = text;
}

/* -------------------------------------------------------------------- UI */

const clamp01 = (v: number) => Math.max(0.04, Math.min(1, v));

function buildCarDetail(box: HTMLElement): void {
  const spec = state.spec;
  const paint = getPaint(spec.paintId);
  const perf = perfOf(spec);
  const bars: [string, number, string][] = [
    ['Güç', spec.maxTorque / 650, `${spec.maxTorque} Nm`],
    ['Hızlanma', 1 - (perf.zeroTo100 || 25) / 16, `${perf.zeroTo100 ? perf.zeroTo100.toFixed(1) : '—'} sn`],
    ['Son hız', perf.topSpeed / 330, `${Math.round(perf.topSpeed)} km/s`],
    ['Tutuş', (spec.grip - 0.88) / 0.32, `${Math.round(spec.grip * 100)}`],
    ['Fren', spec.brakeForce / 22000, `${Math.round(spec.brakeForce / 1000)} kN`],
    ['Dönüş', spec.steerMax / 0.62, `${Math.round((spec.steerMax * 180) / Math.PI)}°`],
  ];
  box.innerHTML =
    `<div class="car-detail-head">` +
    `<span class="car-swatch" style="background:${paint.hex}"></span>` +
    `<div><div class="car-detail-name"></div><div class="car-detail-meta"></div></div>` +
    `</div>` +
    `<p class="car-detail-desc"></p>` +
    `<div class="perf-row">` +
    `<span class="perf-pill">0-100: ${perf.zeroTo100 ? perf.zeroTo100.toFixed(1) + ' sn' : '—'}</span>` +
    `<span class="perf-pill">Son hız: ${Math.round(perf.topSpeed)} km/s</span>` +
    `<span class="perf-pill">Tork: ${spec.maxTorque} Nm</span>` +
    `<span class="perf-pill">Ağırlık: ${spec.mass} kg</span>` +
    `<span class="perf-pill">Çekiş: ${spec.driveBias >= 0.85 ? '4x4' : spec.driveBias >= 0.55 ? 'Önden' : 'Arkadan'}</span>` +
    `</div>` +
    `<div class="stat-grid">` +
    bars
      .map(
        ([label, v, txt]) =>
          `<div class="stat"><span class="stat-label">${label}</span>` +
          `<div class="stat-bar"><div style="width:${(clamp01(v) * 100).toFixed(0)}%"></div></div>` +
          `<span class="stat-val">${txt.split(' ')[0]}</span></div>`,
      )
      .join('') +
    `</div>` +
    `<div class="paint-label">Boya — ${PAINTS.length} renk</div>` +
    `<div class="paint-row">` +
    PAINTS.map(
      (p) =>
        `<button class="paint-btn${p.id === spec.paintId ? ' active' : ''}" data-paint="${p.id}" ` +
        `style="background:${p.hex}" title="${p.name}" aria-label="${p.name}"></button>`,
    ).join('') +
    `</div>`;

  box.querySelector('.car-detail-name')!.textContent = spec.name;
  box.querySelector('.car-detail-meta')!.textContent = `${spec.klass} · ${paint.name}`;
  box.querySelector('.car-detail-desc')!.textContent = spec.desc;
  for (const b of box.querySelectorAll<HTMLButtonElement>('.paint-btn')) {
    b.addEventListener('click', () => setPaint(b.dataset.paint ?? ''));
  }
}

function renderCarUI(): void {
  el('car-count').textContent = `${CARS.length} araç`;
  for (const [detailId, listId] of [
    ['car-detail-start', 'car-list-start'],
    ['car-detail-menu', 'car-list-menu'],
  ]) {
    buildCarDetail(el(detailId));
    const box = el(listId);
    box.innerHTML = '';
    for (const c of CARS) {
      const spec = specFor(c.id);
      const b = document.createElement('button');
      b.className = 'car-card' + (c.id === state.settings.carId ? ' active' : '');
      b.innerHTML =
        `<span class="swatch" style="background:${getPaint(spec.paintId).hex}"></span>` +
        `<span class="car-name"></span><span class="car-class"></span>`;
      b.querySelector('.car-name')!.textContent = c.name;
      b.querySelector('.car-class')!.textContent = SHAPE_NAMES[c.shape];
      b.addEventListener('click', () => setCar(c.id));
      box.appendChild(b);
    }
  }
  el('hud-car').textContent = carLabel(state.spec);
}

function renderChoices(
  containerIds: string[],
  items: { id: string; label: string; title?: string }[],
  activeId: string,
  onPick: (id: string) => void,
): void {
  for (const id of containerIds) {
    const box = el(id);
    box.innerHTML = '';
    for (const it of items) {
      const b = document.createElement('button');
      b.className = 'chip' + (it.id === activeId ? ' active' : '');
      b.textContent = it.label;
      if (it.title) b.title = it.title;
      b.addEventListener('click', () => onPick(it.id));
      box.appendChild(b);
    }
  }
}

function renderTimeList(): void {
  renderChoices(
    ['time-start', 'time-menu'],
    TIMES.map((t) => ({ id: t.id, label: t.label })),
    state.settings.time,
    (id) => {
      state.settings.time = id as TimeId;
      saveSettings();
      renderTimeList();
      applyEnvironment();
    },
  );
}

function renderWeatherList(): void {
  renderChoices(
    ['weather-start', 'weather-menu'],
    WEATHERS.map((w) => ({ id: w.id, label: w.label, title: w.desc })),
    state.settings.weather,
    (id) => {
      state.settings.weather = id as WeatherId;
      saveSettings();
      renderWeatherList();
      applyEnvironment();
    },
  );
  el('weather-desc').textContent = getWeather(state.settings.weather).desc;
}

function renderImageryList(): void {
  renderChoices(
    ['imagery-start', 'imagery-menu'],
    IMAGERY.map((i) => ({ id: i.id, label: i.label })),
    state.settings.imagery,
    (id) => {
      state.settings.imagery = id as ImageryId;
      saveSettings();
      applyImagery();
    },
  );
}

function renderQualityList(): void {
  for (const boxId of ['quality-start', 'menu-quality']) {
    const box = el(boxId);
    box.innerHTML = '';
    (Object.keys(QUALITY) as Quality[]).forEach((q) => {
      const b = document.createElement('button');
      b.className = 'quality-btn' + (q === state.settings.quality ? ' active' : '');
      b.textContent = QUALITY[q].label;
      b.addEventListener('click', () => applyQuality(q, true));
      box.appendChild(b);
    });
  }
}

function renderCalib(): void {
  for (const boxId of ['calib-start', 'calib-menu']) {
    const box = el(boxId);
    box.innerHTML = '';
    for (const d of CALIB_DEFS) {
      const item = document.createElement('div');
      item.className = 'calib-item';
      const head = document.createElement('div');
      head.className = 'calib-head';
      const label = document.createElement('span');
      label.textContent = d.label;
      const val = document.createElement('strong');
      val.textContent = d.fmt(state.settings.calib[d.key]);
      head.append(label, val);
      const range = document.createElement('input');
      range.type = 'range';
      range.min = String(d.min);
      range.max = String(d.max);
      range.step = String(d.step);
      range.value = String(state.settings.calib[d.key]);
      range.title = d.desc;
      range.addEventListener('input', () => {
        state.settings.calib[d.key] = Number(range.value);
        val.textContent = d.fmt(state.settings.calib[d.key]);
        saveSettings();
        // Diğer kutudaki aynı kaydırıcıyı da eşitle
        syncCalibValue(d.key, Number(range.value), d.fmt);
      });
      item.append(head, range);
      box.appendChild(item);
    }
    const note = document.createElement('p');
    note.className = 'calib-note';
    note.textContent =
      'Klavye ipucu: A/D tuşuna kısa basmak artık küçük bir dönüş yapar. Dönüş yardımı %100 yaparsan araç şeridinde çok daha sakin kalır; %0 yaparsan tamamen ham fizik olur.';
    box.appendChild(note);
  }
}

function syncCalibValue(key: keyof Calib, value: number, fmt: (v: number) => string): void {
  for (const boxId of ['calib-start', 'calib-menu']) {
    const box = el(boxId);
    for (const item of Array.from(box.querySelectorAll<HTMLElement>('.calib-item'))) {
      const label = item.querySelector('.calib-head span')?.textContent ?? '';
      const def = CALIB_DEFS.find((d) => d.label === label);
      if (def && def.key === key) {
        const range = item.querySelector<HTMLInputElement>('input[type="range"]');
        const strong = item.querySelector<HTMLElement>('.calib-head strong');
        if (range && range !== document.activeElement) range.value = String(value);
        if (strong) strong.textContent = fmt(value);
      }
    }
  }
}

function resetCalib(): void {
  state.settings.calib = { ...DEFAULT_CALIB };
  saveSettings();
  renderCalib();
  toast('Direksiyon kalibrasyonu varsayılana döndü', 'ok');
}

function renderPresets(): void {
  const box = el('loc-presets');
  box.innerHTML = '';
  for (const p of PRESETS) {
    const b = document.createElement('button');
    b.className = 'chip' + (p.label === state.location.label ? ' active' : '');
    b.textContent = p.label;
    b.addEventListener('click', () => selectLocation(p));
    box.appendChild(b);
  }
}

function updateSelectedLabel(): void {
  el('loc-selected').textContent = `${state.location.label} (${state.location.lat.toFixed(5)}, ${state.location.lon.toFixed(5)})`;
}

function selectLocation(loc: GameLocation): void {
  state.location = { ...loc };
  updateSelectedLabel();
  renderPresets();
  applyEnvironment();
}

async function searchLocation(): Promise<void> {
  const q = el<HTMLInputElement>('loc-input').value.trim();
  const box = el('loc-results');
  if (!q) return;
  box.innerHTML = '';
  toast('Yer aranıyor…', 'info', true);
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&accept-language=tr&q=${encodeURIComponent(q)}`;
    const res = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const list = (await res.json()) as { display_name: string; lat: string; lon: string }[];
    toast('Arama tamamlandı', 'ok');
    if (!list.length) {
      const p = document.createElement('div');
      p.className = 'hint';
      p.textContent = 'Sonuç bulunamadı. Farklı bir arama dene veya şehirlerden birini seç.';
      box.appendChild(p);
      return;
    }
    for (const item of list) {
      const b = document.createElement('button');
      b.className = 'result-item';
      b.textContent = item.display_name;
      b.addEventListener('click', () => {
        const lab = item.display_name.split(',').slice(0, 2).join(',').trim();
        selectLocation({ label: lab, lat: parseFloat(item.lat), lon: parseFloat(item.lon) });
        box.innerHTML = '';
      });
      box.appendChild(b);
    }
  } catch (err) {
    toast('Arama başarısız: ' + (err instanceof Error ? err.message : String(err)), 'error');
  }
}

function useMyLocation(): void {
  if (!navigator.geolocation) {
    toast('Bu tarayıcı konum bilgisini desteklemiyor', 'error');
    return;
  }
  toast('Konum alınıyor…', 'info', true);
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      selectLocation({ label: 'Konumum', lat: pos.coords.latitude, lon: pos.coords.longitude });
      toast('Konumun seçildi', 'ok');
    },
    (err) => toast('Konum alınamadı: ' + err.message, 'error'),
    { enableHighAccuracy: true, timeout: 10000 },
  );
}

/* ---------------------------------------------------------- viewer & kalite */

function initViewer(): void {
  try {
    const sat = new Cesium.UrlTemplateImageryProvider({
      url: 'https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      maximumLevel: 19,
      credit: 'Uydu görüntüsü © Esri, Maxar, Earthstar Geographics',
    });
    const viewer = new Cesium.Viewer('cesium', {
      baseLayer: new Cesium.ImageryLayer(sat),
      baseLayerPicker: false,
      geocoder: false,
      homeButton: false,
      sceneModePicker: false,
      navigationHelpButton: false,
      animation: false,
      timeline: false,
      fullscreenButton: false,
      infoBox: false,
      selectionIndicator: false,
      shadows: false,
      shouldAnimate: false,
      requestRenderMode: false,
    });
    const labels = viewer.imageryLayers.addImageryProvider(
      new Cesium.UrlTemplateImageryProvider({
        url: 'https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
        maximumLevel: 19,
        credit: 'Etiketler © Esri',
      }),
    );
    const osm = viewer.imageryLayers.addImageryProvider(
      new Cesium.UrlTemplateImageryProvider({
        url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
        maximumLevel: 19,
        credit: '© OpenStreetMap katkıcıları',
      }),
    );
    state.layers = { sat: viewer.imageryLayers.get(0), labels, osm };

    viewer.clock.currentTime = Cesium.JulianDate.fromIso8601('2026-06-21T10:00:00Z');
    viewer.scene.globe.enableLighting = true;
    viewer.scene.globe.baseColor = Cesium.Color.fromCssColorString('#16202b');
    if (viewer.scene.skyAtmosphere) viewer.scene.skyAtmosphere.show = true;
    viewer.scene.fog.enabled = true;

    state.viewer = viewer;
    state.city = new CityManager(viewer);
    state.rain = new RainOverlay();
    state.cockpit = new Cockpit();
    state.input = new InputManager({
      onShiftUp: () => {
        state.pendingUp++;
      },
      onShiftDown: () => {
        state.pendingDown++;
      },
      onToggleAuto: toggleAuto,
      onCameraMode: () => {
        if (!state.running) return;
        state.camMode = (state.camMode + 1) % CAM_NAMES.length;
        toast('Kamera: ' + CAM_NAMES[state.camMode]);
      },
      onCameraDist: () => {
        if (!state.running) return;
        state.camDist = (state.camDist + 1) % CAM_DIST.length;
        toast('Kamera mesafesi: ' + DIST_NAMES[state.camDist]);
      },
      onReset: resetCar,
      onHelp: toggleHelp,
      onMenu: onMenuKey,
      onTimeNext: () => cycleTime(1),
      onWeatherNext: () => cycleWeather(1),
    });
    window.addEventListener('gamepadconnected', (e) => {
      toast('Kontrolcü bağlandı: ' + e.gamepad.id, 'ok');
    });
  } catch (err) {
    el('fatal').classList.remove('hidden');
    el('fatal-text').textContent = '3D görünüm başlatılamadı: ' + (err instanceof Error ? err.message : String(err));
  }
}

function applyQuality(q: Quality, reload: boolean): void {
  state.settings.quality = q;
  saveSettings();
  const v = state.viewer;
  if (v) {
    const info = QUALITY[q];
    v.resolutionScale = info.resolution;
    v.scene.postProcessStages.fxaa.enabled = info.fxaa;
    v.shadows = info.shadows;
    v.scene.globe.maximumScreenSpaceError = info.sse;
    const bloom = v.scene.postProcessStages.bloom;
    bloom.enabled = info.bloom;
    if (info.bloom) {
      bloom.uniforms.glowOnly = false;
      bloom.uniforms.contrast = 128;
      bloom.uniforms.brightness = -0.25;
      bloom.uniforms.delta = 1;
      bloom.uniforms.sigma = 2.2;
      bloom.uniforms.stepSize = 1;
    }
  }
  renderQualityList();
  if (reload && state.running && state.car) void loadCity(state.car.lon, state.car.lat, false);
}

function applyImagery(): void {
  const l = state.layers;
  if (l) {
    const mode = state.settings.imagery;
    l.sat.show = mode !== 'map';
    l.labels.show = mode === 'hybrid';
    l.osm.show = mode === 'map';
  }
  renderImageryList();
  applyEnvironment();
}

const TINT = () => el('weather-tint');

/** Saat + hava durumunu güneşe, gökyüzüne, sise ve yağmura uygular. */
function applyEnvironment(): void {
  const v = state.viewer;
  const t = TIMES.find((x) => x.id === state.settings.time) ?? TIMES[2];
  const w = getWeather(state.settings.weather);
  if (v) {
    const utcHour = (((t.hour - state.location.lon / 15) % 24) + 24) % 24;
    const ms = Date.UTC(2026, 5, 21) + Math.round(utcHour * 3600 * 1000);
    v.clock.currentTime = Cesium.JulianDate.fromDate(new Date(ms));
    v.clock.shouldAnimate = false;
    const scene = v.scene;
    scene.globe.enableLighting = true;
    scene.globe.atmosphereLightIntensity = Math.max(2.5, 10 * w.light);
    scene.fog.enabled = true;
    scene.fog.density = w.fog * (t.night ? 1.6 : 1);
    scene.fog.minimumBrightness = t.night ? 0.04 : 0.35 * w.light;
    if (scene.skyAtmosphere) {
      scene.skyAtmosphere.show = true;
      scene.skyAtmosphere.hueShift = w.hue;
      scene.skyAtmosphere.saturationShift = w.rain > 0.5 ? -0.35 : w.id === 'fog' ? -0.3 : 0;
      scene.skyAtmosphere.brightnessShift = w.rain > 0.5 ? -0.12 : 0;
    }
  }
  state.rain?.setIntensity(t.night ? w.rain * 0.85 : w.rain);
  const tint = TINT();
  tint.className = w.id === 'rain' || w.id === 'afterrain' ? 'wet' : w.id === 'fog' ? 'fog' : '';
  el('hud-env').textContent = `${t.label} • ${w.label} • ${IMAGERY.find((i) => i.id === state.settings.imagery)?.label ?? ''}`;
}

function cycleTime(dir: number): void {
  const i = TIMES.findIndex((t) => t.id === state.settings.time);
  const next = TIMES[(i + dir + TIMES.length) % TIMES.length];
  state.settings.time = next.id;
  saveSettings();
  renderTimeList();
  applyEnvironment();
  if (state.running) toast('Saat: ' + next.label);
}

function cycleWeather(dir: number): void {
  const i = WEATHERS.findIndex((w) => w.id === state.settings.weather);
  const next = WEATHERS[(i + dir + WEATHERS.length) % WEATHERS.length];
  state.settings.weather = next.id;
  saveSettings();
  renderWeatherList();
  applyEnvironment();
  if (state.running) toast('Hava: ' + next.label + ' — ' + next.desc);
}

/* --------------------------------------------------------------- oyun akışı */

function createCarEntity(spec: CarSpec): void {
  const v = state.viewer;
  if (!v) return;
  if (state.carEntity) v.entities.remove(state.carEntity);
  state.carEntity = v.entities.add({
    name: 'oyuncu-arabasi',
    model: {
      uri: import.meta.env.BASE_URL + 'models/' + spec.model,
      scale: spec.modelScale,
      minimumPixelSize: 0,
      shadows: Cesium.ShadowMode.ENABLED,
    },
  });
  updateEntity();
  el('hud-car').textContent = carLabel(spec);
}

function updateEntity(): void {
  const e = state.carEntity;
  const car = state.car;
  if (!e || !car) return;
  const pos = Cesium.Cartesian3.fromDegrees(car.lon, car.lat, car.alt);
  const hpr = new Cesium.HeadingPitchRoll(car.heading + state.spec.modelYaw, car.pitch, car.roll);
  e.position = new Cesium.ConstantPositionProperty(pos);
  e.orientation = new Cesium.ConstantProperty(Cesium.Transforms.headingPitchRollQuaternion(pos, hpr));
}

function setCar(id: string): void {
  if (!CARS.some((c) => c.id === id)) return;
  state.settings.carId = id;
  saveSettings();
  state.spec = specFor(id);
  renderCarUI();
  if (state.running && state.viewer) {
    createCarEntity(state.spec);
    resetCar();
    toast('Araç: ' + carLabel(state.spec), 'ok');
  }
}

/** Sürüş sırasında boya değiştirir; araç konumu korunur. */
function setPaint(paintId: string): void {
  if (!PAINTS.some((p) => p.id === paintId)) return;
  const base = getCar(state.settings.carId);
  if (paintId === base.paintId) delete state.settings.paints[state.settings.carId];
  else state.settings.paints[state.settings.carId] = paintId;
  saveSettings();
  state.spec = specFor(state.settings.carId);
  renderCarUI();
  if (state.running && state.viewer) createCarEntity(state.spec);
}

function toggleAuto(): void {
  const car = state.car;
  if (!car || !state.running) return;
  car.auto = !car.auto;
  if (car.auto) {
    if (car.gear === 0) car.gear = 1;
    if (car.gear === -1 && car.vLong > -0.6) car.gear = 0;
  }
  toast('Vites: ' + (car.auto ? 'Otomatik' : 'Manuel — E yükselt, Q düşür'));
}

function resetCar(): void {
  const car = state.car;
  if (!car || !state.running) return;
  car.vLong = 0;
  car.vLat = 0;
  car.yawRate = 0;
  car.roll = 0;
  car.pitch = 0;
  car.steerAngle = 0;
  car.steerSm = 0;
  car.shiftTimer = 0;
  car.stopTimer = 0;
  car.wheelSpin = 0;
  car.gear = car.auto ? 1 : car.gear === -1 ? -1 : 1;
  car.rpm = state.spec.idleRpm;
  const nr = state.city?.nearestRoad(car.lon, car.lat);
  if (nr && nr.distance < 300) {
    car.lon = nr.lon;
    car.lat = nr.lat;
    car.heading = nr.heading;
    toast('Araç yola geri kondu', 'ok');
  } else {
    toast('Araç sıfırlandı', 'ok');
  }
  updateEntity();
}

function toggleHelp(): void {
  if (!state.running) return;
  state.helpOpen = !state.helpOpen;
  el('help').classList.toggle('hidden', !state.helpOpen);
}

function setPaused(p: boolean): void {
  if (!state.running) return;
  state.paused = p;
  el('menu').classList.toggle('hidden', !p);
  if (p) state.helpOpen = false;
  if (p) el('help').classList.add('hidden');
  if (p) renderCarUI();
}

function onMenuKey(): void {
  if (state.helpOpen) {
    toggleHelp();
    return;
  }
  if (!state.running) return;
  setPaused(!state.paused);
}

function backToStart(): void {
  setPaused(false);
  state.running = false;
  el('hud').classList.add('hidden');
  el('menu').classList.add('hidden');
  el('help').classList.add('hidden');
  el('start').classList.remove('hidden');
  if (state.viewer && state.carEntity) {
    state.viewer.entities.remove(state.carEntity);
    state.carEntity = null;
  }
  state.cockpit?.setVisible(false);
  el('hud').classList.remove('cockpit');
  state.city?.clear();
  state.car = null;
  updateSelectedLabel();
  renderPresets();
  renderCarUI();
}

async function startGame(): Promise<void> {
  const v = state.viewer;
  if (!v) return;
  const loc = state.location;
  state.spec = specFor(state.settings.carId);
  state.car = createCarState(loc.lon, loc.lat, 0, true);
  state.car.gear = 1;
  state.car.rpm = state.spec.idleRpm;
  state.running = true;
  state.paused = false;
  state.helpOpen = false;
  state.camMode = 0;
  state.orbit = 0;
  state.pendingUp = 0;
  state.pendingDown = 0;
  state.lastT = 0;
  state.trip = { dist: 0, top: 0, time: 0 };
  state.prevShiftTimer = 0;
  state.prevGear = state.car.gear;
  state.shiftFlash = { dir: 0, t: -1e9 };

  el('start').classList.add('hidden');
  el('menu').classList.add('hidden');
  el('help').classList.add('hidden');
  el('hud').classList.remove('hidden');
  el('hud-car').textContent = carLabel(state.spec);
  el('hud-place').textContent = loc.label;
  setStatus('OpenStreetMap verileri yükleniyor…');
  applyEnvironment();

  state.city?.clear();
  createCarEntity(state.spec);
  updateCamera(v, 0, state.car);
  await loadCity(loc.lon, loc.lat, true);
}

function citySummary(res: {
  buildingCount: number;
  roadCount: number;
  bridgeCount: number;
  busStopCount: number;
  parkingCount: number;
  waterCount: number;
  parkCount: number;
  treeCount: number;
}): string {
  const parts = [
    `${res.buildingCount} bina`,
    `${res.roadCount} yol`,
    res.bridgeCount ? `${res.bridgeCount} köprü` : '',
    res.busStopCount ? `${res.busStopCount} durak` : '',
    res.parkingCount ? `${res.parkingCount} otopark` : '',
    res.waterCount ? `${res.waterCount} su alanı` : '',
    res.parkCount ? `${res.parkCount} park` : '',
    res.treeCount ? `${res.treeCount} ağaç` : '',
  ].filter(Boolean);
  return parts.join(' • ');
}

async function loadCity(lon: number, lat: number, snap: boolean): Promise<void> {
  const city = state.city;
  if (!city) return;
  const q = QUALITY[state.settings.quality];
  if (snap) toast('Harita, binalar, köprüler ve duraklar yükleniyor…', 'info', true);
  try {
    const res = await city.loadAround(lon, lat, q.radius, q.maxBuildings);
    if (res.stale) return;
    if (snap && state.car && state.running) {
      const nr = city.nearestRoad(lon, lat);
      if (nr && nr.distance < 350) {
        const car = state.car;
        car.lon = nr.lon;
        car.lat = nr.lat;
        car.heading = nr.heading;
        car.vLong = 0;
        car.vLat = 0;
        car.yawRate = 0;
      }
      updateEntity();
      updateCamera(state.viewer!, 0, state.car);
    }
    setStatus(citySummary(res));
    if (snap) toast('Hazır: ' + citySummary(res), 'ok');
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    setStatus('OSM verisi yok — harita üzerinden sürebilirsin');
    toast('OSM verisi alınamadı (' + msg + '). Harita üzerinden sürebilirsin.', 'error');
  }
}

function maybeStream(): void {
  const city = state.city;
  const car = state.car;
  if (!city || !car || city.loading) return;
  const c = city.streamCenter;
  if (!c) return;
  const q = QUALITY[state.settings.quality];
  const dLat = (car.lat - c.lat) * 110540;
  const dLon = (car.lon - c.lon) * 111320 * Math.cos((car.lat * Math.PI) / 180);
  if (Math.hypot(dLat, dLon) > q.radius * 0.35) {
    void city
      .loadAround(car.lon, car.lat, q.radius, q.maxBuildings)
      .then((res) => {
        if (!res.stale) setStatus(citySummary(res));
      })
      .catch(() => setStatus('Yeni bölge yüklenemedi — biraz sonra tekrar denenecek'));
  }
}

/* ------------------------------------------------------------- kamera & HUD */

function updateCamera(v: Cesium.Viewer, dt: number, car: CarState): void {
  const cosLat = Math.max(0.15, Math.cos((car.lat * Math.PI) / 180));
  const toLon = (east: number) => car.lon + east / (111320 * cosLat);
  const toLat = (north: number) => car.lat + north / 110540;
  const eastOf = (bearing: number, d: number) => Math.sin(bearing) * d;
  const northOf = (bearing: number, d: number) => Math.cos(bearing) * d;

  if (state.camMode === COCKPIT_MODE) {
    // Kokpit: sürücü gözü, ön camdan dışarı bakar. İç mekân katmanı ayrı canvas ile çizilir.
    const h = car.heading;
    const fwd = 0.18;
    const left = -0.36;
    const east = eastOf(h, fwd) + eastOf(h + Math.PI / 2, left);
    const north = northOf(h, fwd) + northOf(h + Math.PI / 2, left);
    v.camera.setView({
      destination: Cesium.Cartesian3.fromDegrees(toLon(east), toLat(north), car.alt + EYE_HEIGHT[state.spec.shape]),
      orientation: { heading: h, pitch: -0.05 - car.pitch * 0.5, roll: car.roll * 0.6 },
    });
    return;
  }

  if (state.camMode === 2) {
    // Kaput
    v.camera.setView({
      destination: Cesium.Cartesian3.fromDegrees(
        toLon(eastOf(car.heading, 0.5)),
        toLat(northOf(car.heading, 0.5)),
        car.alt + 1.15,
      ),
      orientation: { heading: car.heading, pitch: -0.02, roll: car.roll * 0.5 },
    });
    return;
  }

  if (state.camMode === 3) {
    // Tur
    state.orbit += dt * 0.35;
    const r = 15;
    const h = 5.5;
    v.camera.setView({
      destination: Cesium.Cartesian3.fromDegrees(
        toLon(eastOf(state.orbit, r)),
        toLat(northOf(state.orbit, r)),
        car.alt + h,
      ),
      orientation: { heading: state.orbit + Math.PI, pitch: -Math.atan2(h - 0.8, r), roll: 0 },
    });
    return;
  }

  // Takip kamerası
  const dist = CAM_DIST[state.camDist];
  const height = CAM_HEIGHT[state.camDist];
  const back = car.heading + Math.PI;
  v.camera.setView({
    destination: Cesium.Cartesian3.fromDegrees(
      toLon(eastOf(back, dist)),
      toLat(northOf(back, dist)),
      car.alt + height,
    ),
    orientation: { heading: car.heading, pitch: -Math.atan2(height - 1.1, dist), roll: 0 },
  });
}

function updateHUD(car: CarState, spec: CarSpec): void {
  el('hud-speed').textContent = String(Math.round(car.speedKmh));
  el('hud-gear').textContent = car.gear === -1 ? 'R' : car.gear === 0 ? 'N' : String(car.gear);
  const mode = el('hud-mode');
  mode.textContent = car.auto ? 'OTO' : 'MAN';
  mode.classList.toggle('manual', !car.auto);
  const pct = Math.max(0, Math.min(1, (car.rpm - spec.idleRpm) / (spec.redlineRpm - spec.idleRpm)));
  const fill = el('hud-rpm-fill');
  fill.style.width = (pct * 100).toFixed(1) + '%';
  fill.classList.toggle('red', pct > 0.86);
  el('hud-rpm').textContent = Math.round(car.rpm) + ' dev/dk';
}

/* --------------------------------------------------------------- oyun döngüsü */

function cockpitData(now: number): import('./cockpit').CockpitData {
  const car = state.car!;
  const t = TIMES.find((x) => x.id === state.settings.time) ?? TIMES[2];
  const w = getWeather(state.settings.weather);
  const age = now - state.shiftFlash.t;
  const flash = Math.max(0, 1 - age / 280);
  return {
    car,
    spec: state.spec,
    paint: getPaint(state.spec.paintId).hex,
    place: state.location.label,
    timeLabel: t.label,
    hour: t.hour,
    weatherLabel: w.label,
    weatherGrip: w.grip,
    trip: state.trip,
    paddleUp: state.shiftFlash.dir > 0 ? flash : 0,
    paddleDown: state.shiftFlash.dir < 0 ? flash : 0,
  };
}

function makeCarInput(raw: DriveInput): CarInput {
  const w = getWeather(state.settings.weather);
  const c = state.settings.calib;
  return {
    throttle: raw.throttle,
    brake: raw.brake,
    steer: raw.steer,
    handbrake: raw.handbrake,
    gripScale: w.grip,
    steerRate: c.steerRate,
    steerReturn: c.steerReturn,
    assist: c.assist,
    speedSens: c.speedSens,
  };
}

function loop(now: number): void {
  requestAnimationFrame(loop);
  const v = state.viewer;
  const car = state.car;
  if (!v || !car) {
    state.lastT = now;
    return;
  }
  const dt = Math.min(0.05, state.lastT ? (now - state.lastT) / 1000 : 0.016);
  state.lastT = now;

  state.frames++;
  state.fpsTime += dt;
  if (state.fpsTime >= 0.5) {
    el('hud-fps').textContent = Math.round(state.frames / state.fpsTime) + ' FPS';
    state.frames = 0;
    state.fpsTime = 0;
  }

  // Kokpit katmanı: yalnızca kokpit kamerasında, oyun açıkken görünür
  const cockpitOn = state.running && !state.paused && !state.helpOpen && state.camMode === COCKPIT_MODE;
  el('hud').classList.toggle('cockpit', cockpitOn);
  state.cockpit?.setVisible(cockpitOn);
  if (cockpitOn && state.cockpit) state.cockpit.draw(cockpitData(now));

  if (!state.running || state.paused || state.helpOpen || !state.input) return;

  const spec = state.spec;
  const inp = makeCarInput(state.input.sample());
  const up = state.pendingUp > 0;
  const down = state.pendingDown > 0;
  state.pendingUp = 0;
  state.pendingDown = 0;

  const steps = Math.max(1, Math.min(6, Math.ceil(dt / (1 / 120))));
  const h = dt / steps;
  for (let i = 0; i < steps; i++) stepCar(car, spec, inp, h, i === 0 && up, i === 0 && down);

  // Yolculuk bilgisi ve vites kulakçığı parlaması
  state.trip.dist += Math.abs(car.vLong) * dt;
  state.trip.time += dt;
  if (car.speedKmh > state.trip.top) state.trip.top = car.speedKmh;
  if (car.shiftTimer > state.prevShiftTimer + 0.02 && car.gear !== state.prevGear) {
    state.shiftFlash = { dir: car.gear > state.prevGear ? 1 : -1, t: now };
  }
  state.prevShiftTimer = car.shiftTimer;
  state.prevGear = car.gear;

  const carto = Cesium.Cartographic.fromDegrees(car.lon, car.lat);
  const gh = v.scene.globe.getHeight(carto);
  const ground = typeof gh === 'number' && Number.isFinite(gh) ? gh : 0;
  car.alt += (ground - car.alt) * Math.min(1, dt * 10);

  updateEntity();
  updateCamera(v, dt, car);
  updateHUD(car, spec);

  if (now - state.lastStreamCheck > 500) {
    state.lastStreamCheck = now;
    maybeStream();
  }
}

/* -------------------------------------------------------------------- başlat */

function bindEvents(): void {
  el('start-btn').addEventListener('click', () => void startGame());
  el('resume-btn').addEventListener('click', () => setPaused(false));
  el('btn-menu').addEventListener('click', () => setPaused(true));
  el('btn-help').addEventListener('click', toggleHelp);
  el('help-close').addEventListener('click', toggleHelp);
  el('btn-cam').addEventListener('click', () => {
    if (!state.running) return;
    state.camMode = (state.camMode + 1) % CAM_NAMES.length;
    toast('Kamera: ' + CAM_NAMES[state.camMode]);
  });
  el('btn-dist').addEventListener('click', () => {
    if (!state.running) return;
    state.camDist = (state.camDist + 1) % CAM_DIST.length;
    toast('Kamera mesafesi: ' + DIST_NAMES[state.camDist]);
  });
  el('btn-mode').addEventListener('click', toggleAuto);
  el('btn-time').addEventListener('click', () => cycleTime(1));
  el('btn-weather').addEventListener('click', () => cycleWeather(1));
  el('newloc-btn').addEventListener('click', backToStart);
  el('loc-search').addEventListener('click', () => void searchLocation());
  el('loc-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') void searchLocation();
  });
  el('geo-btn').addEventListener('click', useMyLocation);
  el('calib-reset-start').addEventListener('click', resetCalib);
  el('calib-reset-menu').addEventListener('click', resetCalib);
}

function boot(): void {
  loadSettings();
  state.spec = specFor(state.settings.carId);
  initViewer();
  renderCarUI();
  renderQualityList();
  renderTimeList();
  renderWeatherList();
  renderImageryList();
  renderCalib();
  renderPresets();
  updateSelectedLabel();
  bindEvents();
  applyQuality(state.settings.quality, false);
  applyImagery();
  (window as unknown as { __citydrive: typeof state }).__citydrive = state;
  requestAnimationFrame(loop);
}

boot();
