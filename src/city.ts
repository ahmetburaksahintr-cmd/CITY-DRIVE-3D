import * as Cesium from 'cesium';

export interface NearestRoad {
  lon: number;
  lat: number;
  heading: number;
  distance: number;
}

export interface LoadResult {
  stale: boolean;
  buildingCount: number;
  roadCount: number;
  bridgeCount: number;
  waterCount: number;
  parkCount: number;
  parkingCount: number;
  busStopCount: number;
  treeCount: number;
  barrierCount: number;
}

const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
];

const HIGHWAY_RE =
  'motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|service|motorway_link|trunk_link|primary_link|secondary_link|tertiary_link|road|pedestrian';

interface RawEl {
  type: string;
  id: number;
  lat?: number;
  lon?: number;
  tags?: Record<string, string>;
  geometry?: { lat: number; lon: number }[];
}

interface BuildingDef {
  ring: number[];
  height: number;
  roof: boolean;
  color: [number, number, number];
  d: number;
}

interface RoadDef {
  pts: number[];
  type: string;
  bridge: boolean;
  layer: number;
  len: number;
  d: number;
}

interface AreaDef {
  ring: number[];
  d: number;
  color: [number, number, number];
  height: number;
}

interface PointDef {
  lon: number;
  lat: number;
  d: number;
  kind: string;
}

interface SegmentDef {
  pts: number[];
  height: number;
  d: number;
}

interface BridgeDef {
  road: RoadDef;
  /** Köprü güvertesinin yerden yüksekliği (m). */
  deckH: number;
  /** Asma köprü kule yüksekliği (güverte üstünden, m). */
  towerH: number;
  width: number;
}

const UP = new Cesium.Cartesian3(0, 0, 1);

function hashOf(id: number): number {
  let x = (id ^ 0x9e3779b9) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d) >>> 0;
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b) >>> 0;
  return (x ^ (x >>> 16)) >>> 0;
}

function roadStyle(type: string): { css: string; width: number; meters: number } {
  if (type === 'motorway' || type === 'trunk') return { css: '#3b4046', width: 8, meters: 15 };
  if (type.endsWith('_link')) return { css: '#454a50', width: 5, meters: 9 };
  if (type === 'primary') return { css: '#44494f', width: 6.5, meters: 12 };
  if (type === 'secondary' || type === 'tertiary') return { css: '#4a4f55', width: 5, meters: 9 };
  if (type === 'pedestrian') return { css: '#b9ad98', width: 2.4, meters: 4 };
  if (type === 'service') return { css: '#8d8f92', width: 1.8, meters: 4 };
  if (type === 'living_street') return { css: '#8f9092', width: 3.2, meters: 5 };
  return { css: '#565b61', width: 3.8, meters: 7 };
}

const pxToMeters = (px: number) => px * 1.9;

function metersBetween(lon1: number, lat1: number, lon2: number, lat2: number): number {
  const dx = (lon2 - lon1) * 111320 * Math.cos(((lat1 + lat2) / 2) * (Math.PI / 180));
  const dy = (lat2 - lat1) * 110540;
  return Math.hypot(dx, dy);
}

function geomLength(g: { lat: number; lon: number }[]): number {
  let l = 0;
  for (let i = 1; i < g.length; i++) l += metersBetween(g[i - 1].lon, g[i - 1].lat, g[i].lon, g[i].lat);
  return l;
}

function centroidOf(g: { lat: number; lon: number }[]): { lon: number; lat: number } {
  let lon = 0;
  let lat = 0;
  const n = Math.max(1, g.length - (g.length > 2 ? 1 : 0));
  for (let i = 0; i < n; i++) {
    lon += g[i].lon;
    lat += g[i].lat;
  }
  return { lon: lon / n, lat: lat / n };
}

async function fetchOverpass(lon: number, lat: number, radius: number): Promise<RawEl[]> {
  const around = `around:${Math.round(radius)},${lat.toFixed(6)},${lon.toFixed(6)}`;
  const query =
    `[out:json][timeout:25];(` +
    `way["building"](${around});` +
    `way["highway"~"^(${HIGHWAY_RE})$"](${around});` +
    `way["natural"="water"](${around});` +
    `way["landuse"="reservoir"](${around});` +
    `way["leisure"~"^(park|garden)$"](${around});` +
    `way["amenity"="parking"](${around});` +
    `way["barrier"~"^(fence|wall|guard_rail|city_wall|retaining_wall|hedge)$"](${around});` +
    `node["highway"="bus_stop"](${around});` +
    `node["public_transport"="platform"](${around});` +
    `node["railway"~"^(station|tram_stop|subway_entrance)$"](${around});` +
    `way["public_transport"="platform"](${around});` +
    `way["highway"="platform"](${around});` +
    `node["natural"="tree"](${around});` +
    `);out tags geom;`;
  let lastErr: unknown = null;

  for (const url of OVERPASS_ENDPOINTS) {
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => ctrl.abort(), 16000);
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
        body: 'data=' + encodeURIComponent(query),
        signal: ctrl.signal,
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const json = (await res.json()) as { elements?: RawEl[] };
      window.clearTimeout(timer);
      return json.elements ?? [];
    } catch (err) {
      window.clearTimeout(timer);
      lastErr = err;
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('Overpass sunucuları yanıt vermedi');
}

function closedRing(geoms: { lat: number; lon: number }[]): number[] | null {
  let g = geoms;
  const first = g[0];
  const last = g[g.length - 1];
  if (first.lon === last.lon && first.lat === last.lat) g = g.slice(0, -1);
  if (g.length < 3) return null;
  let minLon = Infinity;
  let maxLon = -Infinity;
  let minLat = Infinity;
  let maxLat = -Infinity;
  const ring: number[] = [];
  for (const p of g) {
    minLon = Math.min(minLon, p.lon);
    maxLon = Math.max(maxLon, p.lon);
    minLat = Math.min(minLat, p.lat);
    maxLat = Math.max(maxLat, p.lat);
    ring.push(p.lon, p.lat);
  }
  if (maxLon - minLon > 0.03 || maxLat - minLat > 0.03) return null;
  ring.push(g[0].lon, g[0].lat);
  return ring;
}

const BUILDING_PALETTE = [
  '#d8d2c6', '#cfc6b8', '#e2d8c8', '#c4bcb2', '#d9cbb4', '#bfc5c9', '#e6dfd2', '#c9b9a6',
  '#d6c2b8', '#b9c0b5', '#e9dccb', '#b8b2a8', '#c8d0d6', '#d4c0a8', '#a9b4b8', '#dcc9b2',
];

function parseCity(
  elements: RawEl[],
  centerLon: number,
  centerLat: number,
): {
  buildings: BuildingDef[];
  roads: RoadDef[];
  waters: AreaDef[];
  parks: AreaDef[];
  parkings: AreaDef[];
  busStops: PointDef[];
  trees: PointDef[];
  barriers: SegmentDef[];
} {
  const buildings: BuildingDef[] = [];
  const roads: RoadDef[] = [];
  const waters: AreaDef[] = [];
  const parks: AreaDef[] = [];
  const parkings: AreaDef[] = [];
  const busStops: PointDef[] = [];
  const trees: PointDef[] = [];
  const barriers: SegmentDef[] = [];

  for (const el of elements) {
    const tags = el.tags;
    const dist = (lon: number, lat: number) =>
      metersBetween(centerLon, centerLat, lon, lat);

    // ---- Düğümler (durak, ağaç, istasyon)
    if (el.type === 'node' && typeof el.lat === 'number' && typeof el.lon === 'number') {
      if (tags?.natural === 'tree') {
        trees.push({ lon: el.lon, lat: el.lat, d: dist(el.lon, el.lat), kind: 'tree' });
      } else if (tags && (tags.highway === 'bus_stop' || tags.public_transport === 'platform' || tags.railway)) {
        busStops.push({
          lon: el.lon,
          lat: el.lat,
          d: dist(el.lon, el.lat),
          kind: tags.railway ? 'station' : tags.highway === 'bus_stop' ? 'bus' : 'platform',
        });
      }
      continue;
    }

    if (el.type !== 'way' || !el.geometry || el.geometry.length < 2 || !tags) continue;
    const geoms = el.geometry;

    // ---- Yollar (köprüler dahil)
    if (tags.highway && HIGHWAY_RE.split('|').includes(tags.highway)) {
      const pts: number[] = [];
      for (const g of geoms) pts.push(g.lon, g.lat);
      const c = centroidOf(geoms);
      roads.push({
        pts,
        type: tags.highway,
        bridge: !!tags.bridge && tags.bridge !== 'no',
        layer: parseInt(tags.layer ?? '0', 10) || 0,
        len: geomLength(geoms),
        d: dist(c.lon, c.lat),
      });
      continue;
    }

    // ---- Binalar
    if (tags.building && tags.building !== 'no') {
      const ring = closedRing(geoms);
      if (!ring) continue;
      const c = centroidOf(geoms);
      const hash = hashOf(el.id);
      const heightTag = parseFloat(tags.height ?? '');
      const levels = parseFloat(tags['building:levels'] ?? '');
      let height: number;
      if (Number.isFinite(heightTag) && heightTag > 0) height = heightTag;
      else if (Number.isFinite(levels) && levels > 0) height = levels * 3.2 + 1.2;
      else height = 6 + (hash % 7) * 1.6;
      height = Math.max(3.5, Math.min(180, height));

      const css = BUILDING_PALETTE[hash % BUILDING_PALETTE.length];
      const r = parseInt(css.slice(1, 3), 16);
      const g = parseInt(css.slice(3, 5), 16);
      const b = parseInt(css.slice(5, 7), 16);
      const shade = 0.82 + ((hash >>> 8) % 32) / 100;
      buildings.push({
        ring,
        height,
        roof: tags['building:part'] === 'roof' || !!tags['roof:shape'],
        color: [
          Math.min(255, Math.round(r * shade)),
          Math.min(255, Math.round(g * shade)),
          Math.min(255, Math.round(b * shade)),
        ],
        d: dist(c.lon, c.lat),
      });
      continue;
    }

    // ---- Su, park, otopark alanları
    const isWater = tags.natural === 'water' || tags.landuse === 'reservoir';
    const isPark = tags.leisure === 'park' || tags.leisure === 'garden';
    const isParking = tags.amenity === 'parking';
    if (isWater || isPark || isParking) {
      const ring = closedRing(geoms);
      if (!ring) continue;
      const c = centroidOf(geoms);
      if (isWater) {
        waters.push({ ring, d: dist(c.lon, c.lat), color: [26, 92, 138], height: 0.35 });
      } else if (isPark) {
        parks.push({ ring, d: dist(c.lon, c.lat), color: [58, 122, 66], height: 0.12 });
      } else {
        parkings.push({ ring, d: dist(c.lon, c.lat), color: [48, 52, 58], height: 0.22 });
      }
      continue;
    }

    // ---- Bariyer / duvar / çit
    if (tags.barrier) {
      const barrier = tags.barrier;
      const hTag = parseFloat(tags.height ?? '');
      let h = 1.1;
      if (barrier === 'wall' || barrier === 'city_wall' || barrier === 'retaining_wall') h = 2.2;
      else if (barrier === 'hedge') h = 1.3;
      if (Number.isFinite(hTag) && hTag > 0) h = Math.min(6, hTag);
      const pts: number[] = [];
      for (const g of geoms) pts.push(g.lon, g.lat);
      const c = centroidOf(geoms);
      const d = dist(c.lon, c.lat);
      if (d < 520) barriers.push({ pts, height: h, d });
      continue;
    }

    // ---- Durak / istasyon platformu (alan)
    if (tags.public_transport === 'platform' || tags.highway === 'platform') {
      const c = centroidOf(geoms);
      busStops.push({ lon: c.lon, lat: c.lat, d: dist(c.lon, c.lat), kind: 'platform' });
    }
  }

  return { buildings, roads, waters, parks, parkings, busStops, trees, barriers };
}

interface BoxDef {
  lon: number;
  lat: number;
  bearing: number;
  len: number;
  wid: number;
  h: number;
  z: number;
  lx?: number;
  ly?: number;
  color: [number, number, number, number];
}

function localMatrix(lon: number, lat: number, bearing: number, lx: number, ly: number, z: number): Cesium.Matrix4 {
  const phi = Math.PI / 2 - bearing;
  const enu = Cesium.Transforms.eastNorthUpToFixedFrame(Cesium.Cartesian3.fromDegrees(lon, lat, 0));
  const q = Cesium.Quaternion.fromAxisAngle(UP, phi);
  const r3 = Cesium.Matrix3.fromQuaternion(q);
  const t = Cesium.Matrix3.multiplyByVector(r3, new Cesium.Cartesian3(lx, ly, z), new Cesium.Cartesian3());
  const local = Cesium.Matrix4.fromRotationTranslation(r3, t);
  return Cesium.Matrix4.multiply(enu, local, new Cesium.Matrix4());
}

function boxInstances(boxes: BoxDef[]): Cesium.GeometryInstance[] {
  return boxes.map((b) => {
    const hx = b.len / 2;
    const hy = b.wid / 2;
    const hz = b.h / 2;
    const geo = new Cesium.BoxGeometry({
      minimum: new Cesium.Cartesian3(-hx, -hy, -hz),
      maximum: new Cesium.Cartesian3(hx, hy, hz),
      vertexFormat: Cesium.PerInstanceColorAppearance.VERTEX_FORMAT,
    });
    return new Cesium.GeometryInstance({
      geometry: geo,
      modelMatrix: localMatrix(b.lon, b.lat, b.bearing, b.lx ?? 0, b.ly ?? 0, b.z),
      attributes: {
        color: Cesium.ColorGeometryInstanceAttribute.fromColor(
          Cesium.Color.fromBytes(b.color[0], b.color[1], b.color[2], Math.round(b.color[3] * 255)),
        ),
      },
    });
  });
}

export class CityManager {
  private viewer: Cesium.Viewer;
  private primitives: (Cesium.Primitive | Cesium.PolylineCollection)[] = [];
  private token = 0;
  private roads: RoadDef[] = [];
  private lastAttempt: { lon: number; lat: number } | null = null;
  private loadedCenter: { lon: number; lat: number } | null = null;
  loading = false;

  constructor(viewer: Cesium.Viewer) {
    this.viewer = viewer;
  }

  get streamCenter(): { lon: number; lat: number } | null {
    return this.lastAttempt ?? this.loadedCenter;
  }

  clear(): void {
    for (const p of this.primitives) this.viewer.scene.primitives.remove(p);
    this.primitives = [];
    this.roads = [];
    this.loadedCenter = null;
  }

  private addPrimitive(p: Cesium.Primitive | Cesium.PolylineCollection): void {
    this.primitives.push(p);
    this.viewer.scene.primitives.add(p);
  }

  async loadAround(lon: number, lat: number, radius: number, maxBuildings: number): Promise<LoadResult> {
    const token = ++this.token;
    this.lastAttempt = { lon, lat };
    this.loading = true;
    try {
      const elements = await fetchOverpass(lon, lat, radius);
      if (token !== this.token) return this.emptyResult(true);

      const parsed = parseCity(elements, lon, lat);
      this.clear();
      this.loadedCenter = { lon, lat };
      this.roads = parsed.roads;

      const bridges = this.findBridges(parsed.roads);
      this.renderRoads(parsed.roads, bridges);
      this.renderBridges(bridges);
      this.renderBuildings(parsed.buildings, maxBuildings);
      const waterCount = this.renderAreas(parsed.waters, 0.72);
      const parkCount = this.renderAreas(parsed.parks, 0.4);
      const parkingCount = this.renderParkings(parsed.parkings);
      const busStopCount = this.renderBusStops(parsed.busStops);
      const treeCount = this.renderTrees(parsed.trees);
      const barrierCount = this.renderBarriers(parsed.barriers);

      return {
        stale: false,
        buildingCount: Math.min(parsed.buildings.length, maxBuildings),
        roadCount: parsed.roads.length,
        bridgeCount: bridges.length,
        waterCount,
        parkCount,
        parkingCount,
        busStopCount,
        treeCount,
        barrierCount,
      };
    } finally {
      if (token === this.token) this.loading = false;
    }
  }

  private emptyResult(stale: boolean): LoadResult {
    return {
      stale,
      buildingCount: 0,
      roadCount: 0,
      bridgeCount: 0,
      waterCount: 0,
      parkCount: 0,
      parkingCount: 0,
      busStopCount: 0,
      treeCount: 0,
      barrierCount: 0,
    };
  }

  /* ------------------------------------------------------------- yollar */

  private renderRoads(roads: RoadDef[], bridges: BridgeDef[]): void {
    const collection = new Cesium.PolylineCollection();
    const bridgeSet = new Set(bridges.map((b) => b.road));
    for (const r of roads) {
      if (bridgeSet.has(r) || r.len < 0.5) continue;
      const heights: number[] = [];
      for (let i = 0; i < r.pts.length; i += 2) heights.push(r.pts[i], r.pts[i + 1], 0.3);
      const positions = Cesium.Cartesian3.fromDegreesArrayHeights(heights);
      const style = roadStyle(r.type);
      collection.add({
        positions,
        width: style.width,
        material: Cesium.Material.fromType('Color', { color: Cesium.Color.fromCssColorString(style.css) }),
      });
    }
    // Köprü güverteleri (yüksek, kalın)
    for (const b of bridges) {
      const heights: number[] = [];
      for (let i = 0; i < b.road.pts.length; i += 2) heights.push(b.road.pts[i], b.road.pts[i + 1], b.deckH + 0.35);
      collection.add({
        positions: Cesium.Cartesian3.fromDegreesArrayHeights(heights),
        width: roadStyle(b.road.type).width + 4,
        material: Cesium.Material.fromType('Color', { color: Cesium.Color.fromCssColorString('#3a3e43') }),
      });
      // Korkuluklar (iki yan)
      for (const side of [-1, 1]) {
        const rp: number[] = [];
        const off = side * (b.width / 2 + 0.4);
        for (let i = 0; i < b.road.pts.length; i += 2) {
          const lon = b.road.pts[i];
          const lat = b.road.pts[i + 1];
          const nx = i + 2 < b.road.pts.length ? b.road.pts[i + 2] : null;
          const ny = i + 2 < b.road.pts.length ? b.road.pts[i + 3] : null;
          let bearing: number;
          if (nx !== null && ny !== null) bearing = Math.atan2((nx - lon) * Math.cos((lat * Math.PI) / 180), ny - lat);
          else bearing = Math.atan2(lon - b.road.pts[i - 2], lat - b.road.pts[i - 1]);
          const cosLat = Math.cos((lat * Math.PI) / 180);
          rp.push(
            lon + (Math.cos(bearing) * off) / (111320 * cosLat),
            lat + (-Math.sin(bearing) * off) / 110540,
            b.deckH + 1.5,
          );
        }
        collection.add({
          positions: Cesium.Cartesian3.fromDegreesArrayHeights(rp),
          width: 2,
          material: Cesium.Material.fromType('Color', { color: Cesium.Color.fromCssColorString('#d7dbe0') }),
        });
      }
    }
    this.addPrimitive(collection);
  }

  private findBridges(roads: RoadDef[]): BridgeDef[] {
    const out: BridgeDef[] = [];
    for (const r of roads) {
      if (!r.bridge || r.len < 12) continue;
      const width = pxToMeters(roadStyle(r.type).width);
      if (r.len > 320) {
        out.push({ road: r, deckH: 42 + Math.min(4, Math.max(0, r.layer)) * 3, towerH: 52, width });
      } else {
        out.push({ road: r, deckH: 5.5 + Math.min(4, Math.max(0, r.layer)) * 2, towerH: 0, width });
      }
    }
    return out;
  }

  /** Köprü ayakları, kuleleri ve asma halatları. */
  private renderBridges(bridges: BridgeDef[]): void {
    if (!bridges.length) return;
    const boxes: BoxDef[] = [];
    const cables: { positions: Cesium.Cartesian3[]; color: string; width: number }[] = [];

    for (const b of bridges) {
      const pts = b.road.pts;
      const segs: { lon: number; lat: number; bearing: number; len: number; start: number }[] = [];
      let cum = 0;
      for (let i = 0; i + 3 < pts.length; i += 2) {
        const lon1 = pts[i];
        const lat1 = pts[i + 1];
        const lon2 = pts[i + 2];
        const lat2 = pts[i + 3];
        const l = metersBetween(lon1, lat1, lon2, lat2);
        if (l < 0.5) continue;
        const bearing = Math.atan2((lon2 - lon1) * Math.cos((lat1 * Math.PI) / 180), lat2 - lat1);
        segs.push({ lon: (lon1 + lon2) / 2, lat: (lat1 + lat2) / 2, bearing, len: l, start: cum });
        cum += l;
      }
      const total = cum;
      if (total < 1) continue;

      // Ayaklar: her 28 m'de bir çift kolon + güverte altı kiriş
      const pierEvery = b.towerH > 0 ? 55 : 28;
      for (let s = pierEvery * 0.5; s < total; s += pierEvery) {
        const seg = segs.find((x) => s >= x.start && s < x.start + x.len) ?? segs[segs.length - 1];
        const ly = (s - seg.start) / seg.len - 0.5;
        const lx = (ly) * seg.len;
        for (const side of [-1, 1]) {
          boxes.push({
            lon: seg.lon, lat: seg.lat, bearing: seg.bearing,
            len: 1.8, wid: 1.8, h: b.deckH, z: b.deckH / 2,
            lx, ly: side * (b.width / 2 - 1.2), color: [150, 152, 155, 1],
          });
        }
        boxes.push({
          lon: seg.lon, lat: seg.lat, bearing: seg.bearing,
          len: 2.2, wid: b.width + 1.5, h: 1.0, z: b.deckH - 0.9,
          lx, ly: 0, color: [120, 123, 128, 1],
        });
      }

      if (b.towerH > 0) {
        // İki kule (25% ve 75%) + ana halatlar + yan halatlar
        const towerPos = [0.25, 0.75].map((f) => f * total);
        for (const s of towerPos) {
          const seg = segs.find((x) => s >= x.start && s < x.start + x.len) ?? segs[segs.length - 1];
          const lx = s - seg.start - seg.len / 2;
          for (const side of [-1, 1]) {
            boxes.push({
              lon: seg.lon, lat: seg.lat, bearing: seg.bearing,
              len: 3.2, wid: 2.6, h: b.deckH + b.towerH, z: (b.deckH + b.towerH) / 2,
              lx, ly: side * (b.width / 2 + 1.2), color: [196, 72, 58, 1],
            });
          }
          boxes.push({
            lon: seg.lon, lat: seg.lat, bearing: seg.bearing,
            len: 3.0, wid: b.width + 5, h: 2.2, z: b.deckH + b.towerH - 2.2,
            lx, ly: 0, color: [180, 64, 52, 1],
          });
        }

        // Halat noktaları: güverte üzerindeki konumlar
        const deckPoint = (f: number, sideSign: number, z: number) => {
          const s = Math.max(0, Math.min(total, f * total));
          const seg = segs.find((x) => s >= x.start && s < x.start + x.len) ?? segs[segs.length - 1];
          const lx = s - seg.start - seg.len / 2;
          const latM = sideSign * (b.width / 2 + 1.2);
          // yerel (lx, latM) → dünya
          const phi = Math.PI / 2 - seg.bearing;
          const east = Math.cos(phi) * lx - Math.sin(phi) * latM;
          const north = Math.sin(phi) * lx + Math.cos(phi) * latM;
          const cosLat = Math.cos((seg.lat * Math.PI) / 180);
          return Cesium.Cartesian3.fromDegrees(
            seg.lon + east / (111320 * cosLat),
            seg.lat + north / 110540,
            b.deckH + z,
          );
        };

        for (const side of [-1, 1]) {
          const cable: Cesium.Cartesian3[] = [];
          // Yan açıklık (başlangıç → kule 1)
          cable.push(deckPoint(0, side, 0.6));
          for (let k = 1; k <= 4; k++) cable.push(deckPoint(0.25 * (k / 4), side, 0.6 + b.towerH * (k / 4)));
          // Ana açıklık (kule 1 → kule 2, parabolik sarkma)
          for (let k = 1; k <= 16; k++) {
            const t = k / 16;
            const f = 0.25 + 0.5 * t;
            const z = 0.6 + b.towerH * Math.pow(2 * t - 1, 2);
            cable.push(deckPoint(f, side, z));
          }
          // Yan açıklık (kule 2 → son)
          for (let k = 1; k <= 4; k++) cable.push(deckPoint(0.75 + 0.25 * (k / 4), side, b.towerH * (1 - k / 4) + 0.6));
          cables.push({ positions: cable, color: '#e3e6ea', width: 2.4 });
        }
      }
    }

    if (boxes.length) {
      this.addPrimitive(
        new Cesium.Primitive({
          geometryInstances: boxInstances(boxes),
          appearance: new Cesium.PerInstanceColorAppearance({ flat: true, translucent: true }),
          asynchronous: false,
        }),
      );
    }
    if (cables.length) {
      const collection = new Cesium.PolylineCollection();
      for (const c of cables) {
        collection.add({
          positions: c.positions,
          width: c.width,
          material: Cesium.Material.fromType('Color', { color: Cesium.Color.fromCssColorString(c.color) }),
        });
      }
      this.addPrimitive(collection);
    }
  }

  /* ---------------------------------------------------------- binalar */

  private renderBuildings(buildings: BuildingDef[], maxBuildings: number): void {
    const chosen = buildings
      .slice()
      .sort((a, b) => a.d - b.d)
      .slice(0, maxBuildings);
    if (!chosen.length) return;

    const instances: Cesium.GeometryInstance[] = [];
    for (const b of chosen) {
      const hierarchy = new Cesium.PolygonHierarchy(Cesium.Cartesian3.fromDegreesArray(b.ring));
      instances.push(
        new Cesium.GeometryInstance({
          geometry: new Cesium.PolygonGeometry({
            polygonHierarchy: hierarchy,
            height: 0,
            extrudedHeight: b.height,
            vertexFormat: Cesium.PerInstanceColorAppearance.VERTEX_FORMAT,
          }),
          attributes: {
            color: Cesium.ColorGeometryInstanceAttribute.fromColor(
              Cesium.Color.fromBytes(b.color[0], b.color[1], b.color[2], 255),
            ),
          },
        }),
      );
    }

    this.addPrimitive(
      new Cesium.Primitive({
        geometryInstances: instances,
        appearance: new Cesium.PerInstanceColorAppearance({
          flat: true,
          translucent: false,
          closed: true,
        }),
        asynchronous: false,
        releaseGeometryInstances: false,
      }),
    );
  }

  /* ---------------------------------------------------- alanlar (su, park) */

  private renderAreas(areas: AreaDef[], alpha: number): number {
    if (!areas.length) return 0;
    const instances: Cesium.GeometryInstance[] = [];
    for (const a of areas) {
      instances.push(
        new Cesium.GeometryInstance({
          geometry: new Cesium.PolygonGeometry({
            polygonHierarchy: new Cesium.PolygonHierarchy(Cesium.Cartesian3.fromDegreesArray(a.ring)),
            height: a.height,
            vertexFormat: Cesium.PerInstanceColorAppearance.VERTEX_FORMAT,
          }),
          attributes: {
            color: Cesium.ColorGeometryInstanceAttribute.fromColor(
              Cesium.Color.fromBytes(a.color[0], a.color[1], a.color[2], Math.round(alpha * 255)),
            ),
          },
        }),
      );
    }
    this.addPrimitive(
      new Cesium.Primitive({
        geometryInstances: instances,
        appearance: new Cesium.PerInstanceColorAppearance({ flat: true, translucent: true }),
        asynchronous: false,
      }),
    );
    return areas.length;
  }

  /** Otoparklar zemin kaplaması + beyaz park çizgileri + birkaç park halinde araç. */
  private renderParkings(parkings: AreaDef[]): number {
    if (!parkings.length) return 0;
    const chosen = parkings.slice().sort((a, b) => a.d - b.d);
    let count = this.renderAreas(chosen, 0.86);

    // Park çizgileri ve basit park halindeki araçlar (instanced box)
    const boxes: BoxDef[] = [];
    for (const p of chosen) {
      const ring = p.ring;
      let minLon = Infinity;
      let maxLon = -Infinity;
      let minLat = Infinity;
      let maxLat = -Infinity;
      for (let i = 0; i < ring.length; i += 2) {
        minLon = Math.min(minLon, ring[i]);
        maxLon = Math.max(maxLon, ring[i]);
        minLat = Math.min(minLat, ring[i + 1]);
        maxLat = Math.max(maxLat, ring[i + 1]);
      }
      const widthM = (maxLon - minLon) * 111320 * Math.cos(((minLat + maxLat) / 2) * (Math.PI / 180));
      const heightM = (maxLat - minLat) * 110540;
      const cols = Math.floor(widthM / 2.7);
      const rows = Math.floor(heightM / 5.4);
      if (cols < 2 || rows < 1) continue;
      let placed = 0;
      for (let r = 0; r < Math.min(rows, 3); r++) {
        for (let c = 0; c < Math.min(cols, 14); c++) {
          if (placed >= 5) break;
          const hash = hashOf(p.ring.length * 131 + r * 977 + c * 31 + Math.round(p.d));
          // Beş aracın ikisi dolu olsun
          if ((hash % 5) > 1) continue;
          const lon = minLon + ((c + 0.5) / cols) * (maxLon - minLon);
          const lat = minLat + ((r + 0.5) / rows) * (maxLat - minLat);
          const colorSet: [number, number, number][] = [
            [200, 40, 40], [230, 200, 60], [220, 224, 228], [40, 70, 160], [40, 140, 90], [25, 26, 30],
          ];
          const col = colorSet[hash % colorSet.length];
          // Park halindeki araba: gövde + kabin
          boxes.push({ lon, lat, bearing: Math.PI / 2, len: 4.3, wid: 1.8, h: 0.75, z: 0.75, color: [...col, 1] });
          boxes.push({ lon, lat, bearing: Math.PI / 2, len: 2.2, wid: 1.6, h: 0.6, z: 1.42, color: [22, 26, 32, 1] });
          placed++;
        }
      }
    }
    if (boxes.length) {
      this.addPrimitive(
        new Cesium.Primitive({
          geometryInstances: boxInstances(boxes),
          appearance: new Cesium.PerInstanceColorAppearance({ flat: true, translucent: true }),
          asynchronous: false,
        }),
      );
    }
    count += boxes.length ? 1 : 0;
    return count > 0 ? chosen.length : 0;
  }

  /* ---------------------------------------------------- otobüs durakları */

  private renderBusStops(stops: PointDef[]): number {
    const chosen = stops.slice().sort((a, b) => a.d - b.d).slice(0, 80);
    if (!chosen.length) return 0;
    const boxes: BoxDef[] = [];
    for (const s of chosen) {
      const nr = this.nearestRoad(s.lon, s.lat);
      const bearing = nr ? nr.heading + Math.PI / 2 : 0; // durak yola paralel
      const roofC: [number, number, number, number] = [38, 46, 56, 1];
      const glass: [number, number, number, number] = [150, 200, 235, 0.55];
      const metal: [number, number, number, number] = [120, 128, 138, 1];
      // Çatı
      boxes.push({ lon: s.lon, lat: s.lat, bearing, len: 3.6, wid: 1.7, h: 0.14, z: 2.55, lx: 0, ly: 0, color: roofC });
      // Arka cam panel
      boxes.push({ lon: s.lon, lat: s.lat, bearing, len: 3.2, wid: 0.08, h: 2.0, z: 1.3, lx: 0, ly: -0.68, color: glass });
      // Yan camlar
      boxes.push({ lon: s.lon, lat: s.lat, bearing, len: 0.08, wid: 1.3, h: 2.0, z: 1.3, lx: 1.62, ly: 0, color: glass });
      boxes.push({ lon: s.lon, lat: s.lat, bearing, len: 0.08, wid: 1.3, h: 2.0, z: 1.3, lx: -1.62, ly: 0, color: glass });
      // Direkler
      for (const lx of [-1.66, 1.66]) {
        for (const ly of [-0.72, 0.72]) {
          boxes.push({ lon: s.lon, lat: s.lat, bearing, len: 0.09, wid: 0.09, h: 2.5, z: 1.25, lx, ly, color: metal });
        }
      }
      // Bank
      boxes.push({ lon: s.lon, lat: s.lat, bearing, len: 2.3, wid: 0.42, h: 0.08, z: 0.5, lx: 0, ly: -0.36, color: [140, 104, 62, 1] });
      // Durak tabelası (mavi)
      boxes.push({ lon: s.lon, lat: s.lat, bearing, len: 0.08, wid: 0.08, h: 3.1, z: 1.55, lx: 2.3, ly: 0.5, color: metal });
      boxes.push({ lon: s.lon, lat: s.lat, bearing, len: 0.55, wid: 0.07, h: 0.55, z: 3.0, lx: 2.3, ly: 0.5, color: [30, 110, 210, 1] });
    }
    this.addPrimitive(
      new Cesium.Primitive({
        geometryInstances: boxInstances(boxes),
        appearance: new Cesium.PerInstanceColorAppearance({ flat: true, translucent: true }),
        asynchronous: false,
      }),
    );
    return chosen.length;
  }

  /* ---------------------------------------------------------------- ağaçlar */

  private renderTrees(trees: PointDef[]): number {
    const chosen = trees.slice().sort((a, b) => a.d - b.d).slice(0, 260);
    if (!chosen.length) return 0;
    const instances: Cesium.GeometryInstance[] = [];
    for (const t of chosen) {
      const hash = hashOf(Math.round(t.lon * 1e5) + Math.round(t.lat * 1e5));
      const scale = 3.2 + (hash % 30) / 10;
      const shade = 50 + (hash % 40);
      const enu = Cesium.Transforms.eastNorthUpToFixedFrame(Cesium.Cartesian3.fromDegrees(t.lon, t.lat, scale + 2.0));
      const geo = new Cesium.EllipsoidGeometry({
        radii: new Cesium.Cartesian3(scale * 0.75, scale * 0.75, scale),
        vertexFormat: Cesium.PerInstanceColorAppearance.VERTEX_FORMAT,
      });
      instances.push(
        new Cesium.GeometryInstance({
          geometry: geo,
          modelMatrix: enu,
          attributes: {
            color: Cesium.ColorGeometryInstanceAttribute.fromColor(
              Cesium.Color.fromBytes(28 + (hash % 20), shade + 40, 30 + (hash % 18), 255),
            ),
          },
        }),
      );
    }
    this.addPrimitive(
      new Cesium.Primitive({
        geometryInstances: instances,
        appearance: new Cesium.PerInstanceColorAppearance({ flat: true, translucent: false }),
        asynchronous: false,
      }),
    );
    return chosen.length;
  }

  /* ------------------------------------------------------------- bariyerler */

  private renderBarriers(barriers: SegmentDef[]): number {
    const chosen = barriers.slice().sort((a, b) => a.d - b.d).slice(0, 120);
    const boxes: BoxDef[] = [];
    for (const b of chosen) {
      const pts = b.pts;
      let acc = 0;
      for (let i = 0; i + 3 < pts.length; i += 2) {
        const lon1 = pts[i];
        const lat1 = pts[i + 1];
        const lon2 = pts[i + 2];
        const lat2 = pts[i + 3];
        const l = metersBetween(lon1, lat1, lon2, lat2);
        if (l < 0.6) continue;
        if (l > 18) continue; // çok uzun parçayı atla (bozuk veri)
        acc += l;
        if (boxes.length > 900 || acc > 400) break;
        const bearing = Math.atan2((lon2 - lon1) * Math.cos((lat1 * Math.PI) / 180), lat2 - lat1);
        boxes.push({
          lon: (lon1 + lon2) / 2,
          lat: (lat1 + lat2) / 2,
          bearing,
          len: l,
          wid: 0.3,
          h: b.height,
          z: b.height / 2,
          color: [176, 172, 164, 1],
        });
      }
    }
    if (!boxes.length) return 0;
    this.addPrimitive(
      new Cesium.Primitive({
        geometryInstances: boxInstances(boxes),
        appearance: new Cesium.PerInstanceColorAppearance({ flat: true, translucent: false }),
        asynchronous: false,
      }),
    );
    return chosen.length;
  }

  /** Verilen noktaya en yakın yol noktası ve o yolun yönü. */
  nearestRoad(lon: number, lat: number): NearestRoad | null {
    if (!this.roads.length) return null;
    const cosLat = Math.cos((lat * Math.PI) / 180);
    const toX = (lo: number) => (lo - lon) * 111320 * cosLat;
    const toY = (la: number) => (la - lat) * 110540;
    let best: NearestRoad | null = null;
    let bestD2 = Infinity;

    for (const r of this.roads) {
      const p = r.pts;
      for (let i = 0; i + 3 < p.length; i += 2) {
        const ax = toX(p[i]);
        const ay = toY(p[i + 1]);
        const bx = toX(p[i + 2]);
        const by = toY(p[i + 3]);
        const dx = bx - ax;
        const dy = by - ay;
        const len2 = dx * dx + dy * dy || 1e-6;
        let t = -(ax * dx + ay * dy) / len2;
        t = Math.max(0, Math.min(1, t));
        const px = ax + dx * t;
        const py = ay + dy * t;
        const d2 = px * px + py * py;
        if (d2 < bestD2) {
          bestD2 = d2;
          best = {
            lon: p[i] + (p[i + 2] - p[i]) * t,
            lat: p[i + 1] + (p[i + 3] - p[i + 1]) * t,
            heading: Math.atan2(dx, dy),
            distance: Math.sqrt(d2),
          };
        }
      }
    }
    return best;
  }
}

