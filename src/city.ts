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
}

const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
];

const HIGHWAY_RE =
  'motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|service|motorway_link|trunk_link|primary_link|secondary_link|tertiary_link|road|pedestrian';

interface RawWay {
  type: string;
  id: number;
  tags?: Record<string, string>;
  geometry?: { lat: number; lon: number }[];
}

interface BuildingDef {
  ring: number[];
  height: number;
  color: [number, number, number];
  d: number;
}

interface RoadDef {
  pts: number[];
  type: string;
}

function hashOf(id: number): number {
  let x = (id ^ 0x9e3779b9) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d) >>> 0;
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b) >>> 0;
  return (x ^ (x >>> 16)) >>> 0;
}

function roadStyle(type: string): { css: string; width: number } {
  if (type === 'motorway' || type === 'trunk') return { css: '#d9772e', width: 5 };
  if (type.endsWith('_link')) return { css: '#e09a45', width: 3.2 };
  if (type === 'primary') return { css: '#f0b24a', width: 4.4 };
  if (type === 'secondary' || type === 'tertiary') return { css: '#f2d27c', width: 3.4 };
  if (type === 'pedestrian') return { css: '#d9c8a4', width: 2.2 };
  if (type === 'service') return { css: '#b7b3a8', width: 1.5 };
  if (type === 'living_street') return { css: '#e9e4d8', width: 2.2 };
  return { css: '#e6e2d8', width: 2.6 };
}

function localDist(lon1: number, lat1: number, lon2: number, lat2: number): number {
  const dx = (lon2 - lon1) * 111320 * Math.cos((lat1 * Math.PI) / 180);
  const dy = (lat2 - lat1) * 110540;
  return Math.hypot(dx, dy);
}

async function fetchOverpass(lon: number, lat: number, radius: number): Promise<RawWay[]> {
  const around = `around:${Math.round(radius)},${lat.toFixed(6)},${lon.toFixed(6)}`;
  const query = `[out:json][timeout:25];(way["building"](${around});way["highway"~"^(${HIGHWAY_RE})$"](${around}););out tags geom;`;
  let lastErr: unknown = null;

  for (const url of OVERPASS_ENDPOINTS) {
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => ctrl.abort(), 14000);
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: 'data=' + encodeURIComponent(query),
        signal: ctrl.signal,
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const json = (await res.json()) as { elements?: RawWay[] };
      window.clearTimeout(timer);
      return json.elements ?? [];
    } catch (err) {
      window.clearTimeout(timer);
      lastErr = err;
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('Overpass sunucuları yanıt vermedi');
}

function parseCity(
  elements: RawWay[],
  centerLon: number,
  centerLat: number,
): { buildings: BuildingDef[]; roads: RoadDef[] } {
  const buildings: BuildingDef[] = [];
  const roads: RoadDef[] = [];

  for (const el of elements) {
    if (el.type !== 'way' || !el.geometry || el.geometry.length < 2 || !el.tags) continue;
    const tags = el.tags;

    if (tags.highway) {
      const type = tags.highway;
      const style = roadStyle(type);
      if (style.width <= 0) continue;
      const pts: number[] = [];
      for (const g of el.geometry) pts.push(g.lon, g.lat);
      roads.push({ pts, type });
      continue;
    }

    if (!tags.building || tags.building === 'no') continue;
    let geoms = el.geometry;
    const first = geoms[0];
    const last = geoms[geoms.length - 1];
    if (first.lon === last.lon && first.lat === last.lat) geoms = geoms.slice(0, -1);
    if (geoms.length < 3) continue;

    // Çok büyük (bozuk) alanları atla
    let minLon = Infinity;
    let maxLon = -Infinity;
    let minLat = Infinity;
    let maxLat = -Infinity;
    const ring: number[] = [];
    for (const g of geoms) {
      minLon = Math.min(minLon, g.lon);
      maxLon = Math.max(maxLon, g.lon);
      minLat = Math.min(minLat, g.lat);
      maxLat = Math.max(maxLat, g.lat);
      ring.push(g.lon, g.lat);
    }
    if (maxLon - minLon > 0.02 || maxLat - minLat > 0.02) continue;
    ring.push(geoms[0].lon, geoms[0].lat);

    const hash = hashOf(el.id);
    const heightTag = parseFloat(tags.height ?? '');
    const levels = parseFloat(tags['building:levels'] ?? '');
    let height: number;
    if (Number.isFinite(heightTag) && heightTag > 0) height = heightTag;
    else if (Number.isFinite(levels) && levels > 0) height = levels * 3.2 + 1.2;
    else height = 6 + (hash % 7) * 1.6;
    height = Math.max(3.5, Math.min(180, height));

    const palette = ['#d8d2c6', '#cfc6b8', '#e2d8c8', '#c4bcb2', '#d9cbb4', '#bfc5c9', '#e6dfd2', '#c9b9a6', '#d6c2b8', '#b9c0b5'];
    const css = palette[hash % palette.length];
    const r = parseInt(css.slice(1, 3), 16);
    const g = parseInt(css.slice(3, 5), 16);
    const b = parseInt(css.slice(5, 7), 16);
    const shade = 0.85 + ((hash >>> 8) % 30) / 100;

    buildings.push({
      ring,
      height,
      color: [Math.min(255, Math.round(r * shade)), Math.min(255, Math.round(g * shade)), Math.min(255, Math.round(b * shade))],
      d: localDist(centerLon, centerLat, (minLon + maxLon) / 2, (minLat + maxLat) / 2),
    });
  }

  return { buildings, roads };
}

export class CityManager {
  private viewer: Cesium.Viewer;
  private buildingPrimitive: Cesium.Primitive | null = null;
  private roadEntities: Cesium.Entity[] = [];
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
    if (this.buildingPrimitive) {
      this.viewer.scene.primitives.remove(this.buildingPrimitive);
      this.buildingPrimitive = null;
    }
    if (this.roadEntities.length) {
      this.viewer.entities.suspendEvents();
      for (const e of this.roadEntities) this.viewer.entities.remove(e);
      this.viewer.entities.resumeEvents();
      this.roadEntities = [];
    }
    this.roads = [];
    this.loadedCenter = null;
  }

  async loadAround(lon: number, lat: number, radius: number, maxBuildings: number): Promise<LoadResult> {
    const token = ++this.token;
    this.lastAttempt = { lon, lat };
    this.loading = true;
    try {
      const elements = await fetchOverpass(lon, lat, radius);
      if (token !== this.token) return { stale: true, buildingCount: 0, roadCount: 0 };

      const { buildings, roads } = parseCity(elements, lon, lat);
      this.clear();
      this.loadedCenter = { lon, lat };
      this.renderRoads(roads);
      this.renderBuildings(buildings, maxBuildings);
      this.roads = roads;
      return { stale: false, buildingCount: Math.min(buildings.length, maxBuildings), roadCount: roads.length };
    } finally {
      if (token === this.token) this.loading = false;
    }
  }

  private renderRoads(roads: RoadDef[]): void {
    const v = this.viewer;
    v.entities.suspendEvents();
    for (const r of roads) {
      const style = roadStyle(r.type);
      const heights: number[] = [];
      for (let i = 0; i < r.pts.length; i += 2) heights.push(r.pts[i], r.pts[i + 1], 0.25);
      const positions = Cesium.Cartesian3.fromDegreesArrayHeights(heights);
      const entity = v.entities.add({
        polyline: {
          positions,
          width: style.width,
          material: new Cesium.ColorMaterialProperty(Cesium.Color.fromCssColorString(style.css)),
          arcType: Cesium.ArcType.NONE,
        },
      });
      this.roadEntities.push(entity);
    }
    v.entities.resumeEvents();
  }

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

    const primitive = new Cesium.Primitive({
      geometryInstances: instances,
      appearance: new Cesium.PerInstanceColorAppearance({ flat: true, translucent: false }),
      asynchronous: false,
      releaseGeometryInstances: false,
    });
    this.buildingPrimitive = primitive;
    this.viewer.scene.primitives.add(primitive);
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
