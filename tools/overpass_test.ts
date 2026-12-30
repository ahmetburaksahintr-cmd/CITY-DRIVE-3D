// Overpass sorgusunu ve sayıları sınar: `bun tools/overpass_test.ts [lat] [lon] [radius]`
const lat = Number(process.argv[2] ?? 41.0082);
const lon = Number(process.argv[3] ?? 28.9784);
const radius = Number(process.argv[4] ?? 480);
const HIGHWAY_RE =
  'motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|service|motorway_link|trunk_link|primary_link|secondary_link|tertiary_link|road|pedestrian';
const around = `around:${radius},${lat},${lon}`;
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
const t0 = Date.now();
const res = await fetch('https://overpass-api.de/api/interpreter', {
  method: 'POST',
  headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
  body: 'data=' + encodeURIComponent(query),
});
console.log('HTTP', res.status, 'süre', ((Date.now() - t0) / 1000).toFixed(1) + 's');
const json = (await res.json()) as { elements: { type: string; tags?: Record<string, string>; geometry?: unknown[] }[] };
const counts: Record<string, number> = {};
let bridgeLen = 0;
for (const e of json.elements) {
  const t = e.tags ?? {};
  let k = e.type;
  if (t.building) k = 'building';
  else if (t.highway === 'bus_stop' || t.public_transport === 'platform' || t.railway || t.highway === 'platform') k = 'stop';
  else if (t.highway) {
    k = t.bridge && t.bridge !== 'no' ? 'road_bridge' : 'road';
    if (k === 'road_bridge' && e.geometry) bridgeLen++;
  } else if (t.natural === 'tree') k = 'tree';
  else if (t.natural === 'water' || t.landuse === 'reservoir') k = 'water';
  else if (t.leisure) k = 'park';
  else if (t.amenity === 'parking') k = 'parking';
  else if (t.barrier) k = 'barrier';
  counts[k] = (counts[k] ?? 0) + 1;
}
console.log(counts);
