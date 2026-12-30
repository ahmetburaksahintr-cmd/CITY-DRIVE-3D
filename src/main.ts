import * as Cesium from 'cesium';
import 'cesium/Build/Cesium/Widgets/widgets.css';
import './styles.css';
import { CARS, getCar, type CarSpec } from './cars';
import { createCarState, stepCar, type CarState } from './physics';
import { CityManager } from './city';
import { InputManager } from './input';

function el<T extends HTMLElement>(id: string): T {
  const e = document.getElementById(id);
  if (!e) throw new Error('Eksik öğe: ' + id);
  return e as T;
}

type Quality = 'low' | 'medium' | 'high';
type TimeOfDay = 'day' | 'sunset';
interface Settings {
  carId: string;
  quality: Quality;
  time: TimeOfDay;
}
interface GameLocation {
  lon: number;
  lat: number;
  label: string;
}

const QUALITY: Record<
  Quality,
  { label: string; radius: number; maxBuildings: number; resolution: number; fxaa: boolean; shadows: boolean; sse: number }
> = {
  low: { label: 'Düşük', radius: 320, maxBuildings: 450, resolution: 0.65, fxaa: false, shadows: false, sse: 4 },
  medium: { label: 'Orta', radius: 480, maxBuildings: 900, resolution: 0.85, fxaa: true, shadows: true, sse: 2 },
  high: { label: 'Yüksek', radius: 650, maxBuildings: 1500, resolution: 1.0, fxaa: true, shadows: true, sse: 1.5 },
};

const PRESETS: GameLocation[] = [
  { label: 'İstanbul', lat: 41.0082, lon: 28.9784 },
  { label: 'Ankara', lat: 39.9334, lon: 32.8597 },
  { label: 'İzmir', lat: 38.4237, lon: 27.1428 },
  { label: 'Bursa', lat: 40.1885, lon: 29.061 },
  { label: 'Antalya', lat: 36.8969, lon: 30.7133 },
  { label: 'Londra', lat: 51.5074, lon: -0.1278 },
  { label: 'New York', lat: 40.758, lon: -73.9855 },
  { label: 'Paris', lat: 48.8566, lon: 2.3522 },
  { label: 'Tokyo', lat: 35.6762, lon: 139.6503 },
];

const CAM_DIST = [6.2, 9.8, 15.5];
const CAM_HEIGHT = [2.4, 3.6, 5.6];
const TIME_NAMES: Record<TimeOfDay, string> = { day: 'Gündüz', sunset: 'Gün batımı' };
const CAM_NAMES = ['Takip', 'Kaput', 'Tur'];
const DIST_NAMES = ['Yakın', 'Normal', 'Uzak'];
const STORAGE_KEY = 'citydrive3d.settings.v1';

const state = {
  viewer: null as Cesium.Viewer | null,
  city: null as CityManager | null,
  input: null as InputManager | null,
  settings: { carId: 'teal', quality: 'medium', time: 'sunset' } as Settings,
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
};

/* ---------------------------------------------------------------- ayarlar */

function loadSettings(): void {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const s = JSON.parse(raw) as Partial<Settings>;
    if (s.carId && CARS.some((c) => c.id === s.carId)) state.settings.carId = s.carId;
    if (s.quality && s.quality in QUALITY) state.settings.quality = s.quality;
    if (s.time && s.time in TIME_NAMES) state.settings.time = s.time;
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

function renderCarLists(): void {
  for (const box of [el('car-list'), el('menu-car-list')]) {
    box.innerHTML = '';
    for (const c of CARS) {
      const b = document.createElement('button');
      b.className = 'car-card' + (c.id === state.settings.carId ? ' active' : '');
      b.innerHTML =
        '<span class="car-name"></span><span class="car-desc"></span><span class="car-stats"></span>';
      b.querySelector('.car-name')!.textContent = c.name;
      b.querySelector('.car-desc')!.textContent = c.desc;
      b.querySelector('.car-stats')!.textContent = c.stats;
      b.addEventListener('click', () => setCar(c.id));
      box.appendChild(b);
    }
  }
}

function renderQualityLists(): void {
  for (const box of [el('quality-start'), el('menu-quality')]) {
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
  applyTime();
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
    const provider = new Cesium.UrlTemplateImageryProvider({
      url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
      maximumLevel: 19,
      credit: '© OpenStreetMap katkıcıları',
    });
    const viewer = new Cesium.Viewer('cesium', {
      baseLayer: new Cesium.ImageryLayer(provider),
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
    viewer.clock.currentTime = Cesium.JulianDate.fromIso8601('2026-06-21T10:00:00Z');
    viewer.scene.globe.enableLighting = false;
    viewer.scene.globe.baseColor = Cesium.Color.fromCssColorString('#16202b');
    if (viewer.scene.skyAtmosphere) viewer.scene.skyAtmosphere.show = true;
    viewer.scene.fog.enabled = true;

    state.viewer = viewer;
    state.city = new CityManager(viewer);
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
        state.camMode = (state.camMode + 1) % 3;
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
  }
  renderQualityLists();
  if (reload && state.running && state.car) void loadCity(state.car.lon, state.car.lat, false);
}

function renderTimeLists(): void {
  for (const box of [el('time-start'), el('menu-time')]) {
    box.innerHTML = '';
    (Object.keys(TIME_NAMES) as TimeOfDay[]).forEach((t) => {
      const b = document.createElement('button');
      b.className = 'quality-btn' + (t === state.settings.time ? ' active' : '');
      b.textContent = TIME_NAMES[t];
      b.addEventListener('click', () => {
        state.settings.time = t;
        saveSettings();
        renderTimeLists();
        applyTime();
      });
      box.appendChild(b);
    });
  }
}

/** Güneşi seçili konumun yerel saatine göre ayarlar (gündüz ya da gün batımı). */
function applyTime(): void {
  const v = state.viewer;
  if (!v) return;
  const localHour = state.settings.time === 'sunset' ? 17.5 : 11.5;
  const utcHour = (((localHour - state.location.lon / 15) % 24) + 24) % 24;
  const ms = Date.UTC(2026, 5, 21) + Math.round(utcHour * 3600 * 1000);
  v.clock.currentTime = Cesium.JulianDate.fromDate(new Date(ms));
  v.clock.shouldAnimate = false;
  v.scene.globe.enableLighting = true;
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
  state.settings.carId = id;
  saveSettings();
  state.spec = getCar(id);
  renderCarLists();
  el('hud-car').textContent = state.spec.name;
  if (state.running && state.viewer) {
    createCarEntity(state.spec);
    resetCar();
  }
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
  state.city?.clear();
  state.car = null;
  updateSelectedLabel();
  renderPresets();
}

async function startGame(): Promise<void> {
  const v = state.viewer;
  if (!v) return;
  const loc = state.location;
  state.spec = getCar(state.settings.carId);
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

  el('start').classList.add('hidden');
  el('menu').classList.add('hidden');
  el('help').classList.add('hidden');
  el('hud').classList.remove('hidden');
  el('hud-car').textContent = state.spec.name;
  el('hud-place').textContent = loc.label;
  setStatus('OpenStreetMap verileri yükleniyor…');
  applyTime();

  state.city?.clear();
  createCarEntity(state.spec);
  updateCamera(v, 0, state.car);
  await loadCity(loc.lon, loc.lat, true);
}

async function loadCity(lon: number, lat: number, snap: boolean): Promise<void> {
  const city = state.city;
  if (!city) return;
  const q = QUALITY[state.settings.quality];
  if (snap) toast('OpenStreetMap verileri yükleniyor…', 'info', true);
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
    setStatus(`${res.buildingCount} bina • ${res.roadCount} yol`);
    if (snap) toast(`Hazır: ${res.buildingCount} bina, ${res.roadCount} yol`, 'ok');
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
        if (!res.stale) setStatus(`${res.buildingCount} bina • ${res.roadCount} yol`);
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

  if (state.camMode === 1) {
    // Kaput / kokpit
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

  if (state.camMode === 2) {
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

  if (!state.running || state.paused || state.helpOpen || !state.input) return;

  const spec = state.spec;
  const inp = state.input.sample();
  const up = state.pendingUp > 0;
  const down = state.pendingDown > 0;
  state.pendingUp = 0;
  state.pendingDown = 0;

  const steps = Math.max(1, Math.min(6, Math.ceil(dt / (1 / 120))));
  const h = dt / steps;
  for (let i = 0; i < steps; i++) stepCar(car, spec, inp, h, i === 0 && up, i === 0 && down);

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
    state.camMode = (state.camMode + 1) % 3;
    toast('Kamera: ' + CAM_NAMES[state.camMode]);
  });
  el('btn-dist').addEventListener('click', () => {
    if (!state.running) return;
    state.camDist = (state.camDist + 1) % CAM_DIST.length;
    toast('Kamera mesafesi: ' + DIST_NAMES[state.camDist]);
  });
  el('btn-mode').addEventListener('click', toggleAuto);
  el('newloc-btn').addEventListener('click', backToStart);
  el('loc-search').addEventListener('click', () => void searchLocation());
  el('loc-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') void searchLocation();
  });
  el('geo-btn').addEventListener('click', useMyLocation);
}

function boot(): void {
  loadSettings();
  state.spec = getCar(state.settings.carId);
  initViewer();
  renderCarLists();
  renderQualityLists();
  renderTimeLists();
  renderPresets();
  updateSelectedLabel();
  bindEvents();
  applyQuality(state.settings.quality, false);
  applyTime();
  (window as unknown as { __citydrive: typeof state }).__citydrive = state;
  requestAnimationFrame(loop);
}

boot();
