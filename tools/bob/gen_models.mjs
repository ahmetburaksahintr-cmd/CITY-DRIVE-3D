// Tüm araç modellerini üretir: 5 gövde × 16 renk = 80 GLB.
// Kullanım: bun tools/bob/gen_models.mjs [--only gt]   (BOB env ile bob.exe yolu verilebilir)
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dir, '../..');
const BOB =
  process.env.BOB ??
  (existsSync('C:/Users/fatih/.local/bin/bob.exe') ? 'C:/Users/fatih/.local/bin/bob.exe' : 'bob');

// Şablon: kaynak pipe ve içindeki varsayılan boya malzemesi (renk değişimi için)
export const SHAPES = {
  coupe: { pipe: 'tools/bob/tm_coupe.pipe', base: '#0b6f76', metal: 0.75, rough: 0.22 },
  muscle: { pipe: 'tools/bob/tm_muscle.pipe', base: '#a30d10', metal: 0.7, rough: 0.25 },
  suv: { pipe: 'tools/bob/tm_suv.pipe', base: '#e6e3da', metal: 0.35, rough: 0.28 },
  sedan: { pipe: 'tools/bob/tm_sedan.pipe', base: '#22a06b', metal: 0.6, rough: 0.24 },
  hatch: { pipe: 'tools/bob/tm_hatch.pipe', base: '#e08a00', metal: 0.6, rough: 0.24 },
};

// Gökkuşağı paleti — src/cars.ts içindeki PAINTS ile aynı olmalı
export const PAINTS = {
  red: { hex: '#d81e26', metal: 0.6, rough: 0.24 },
  orange: { hex: '#ff6a00', metal: 0.55, rough: 0.26 },
  yellow: { hex: '#f2c200', metal: 0.5, rough: 0.24 },
  lime: { hex: '#86d31a', metal: 0.45, rough: 0.26 },
  green: { hex: '#11913f', metal: 0.6, rough: 0.24 },
  turquoise: { hex: '#0b8f94', metal: 0.75, rough: 0.22 },
  sky: { hex: '#1e9bff', metal: 0.6, rough: 0.22 },
  blue: { hex: '#1533b5', metal: 0.72, rough: 0.22 },
  indigo: { hex: '#4a2ea8', metal: 0.7, rough: 0.24 },
  purple: { hex: '#7d2bb8', metal: 0.65, rough: 0.22 },
  magenta: { hex: '#d61f8c', metal: 0.6, rough: 0.22 },
  pink: { hex: '#ff5fa2', metal: 0.5, rough: 0.24 },
  gold: { hex: '#c9a227', metal: 0.95, rough: 0.18 },
  silver: { hex: '#b9c0c8', metal: 0.95, rough: 0.2 },
  white: { hex: '#e8e8e8', metal: 0.25, rough: 0.25 },
  black: { hex: '#17191d', metal: 0.55, rough: 0.2 },
};

const onlyArg = process.argv.indexOf('--only');
const onlyShape = onlyArg >= 0 ? process.argv[onlyArg + 1] : null;
const outDir = join(root, 'public/models');
mkdirSync(outDir, { recursive: true });
const tmp = join(tmpdir(), 'citydrive_pipe');

let made = 0;
for (const [shapeId, shape] of Object.entries(SHAPES)) {
  if (onlyShape && onlyShape !== shapeId) continue;
  const source = readFileSync(join(root, shape.pipe), 'utf8');
  const baseMat = `mat(color="${shape.base}", metallic=${shape.metal}, roughness=${shape.rough}, clearcoat=1)`;
  if (!source.includes(baseMat)) throw new Error(`${shapeId}: boya malzemesi bulunamadı (${baseMat})`);
  for (const [paintId, paint] of Object.entries(PAINTS)) {
    const pipe = source.replaceAll(
      baseMat,
      `mat(color="${paint.hex}", metallic=${paint.metal}, roughness=${paint.rough}, clearcoat=1)`,
    );
    writeFileSync(tmp + '.pipe', pipe);
    const out = join(outDir, `car_${shapeId}_${paintId}.glb`);
    const r = spawnSync(BOB, ['eval', tmp + '.pipe', '--scene', '-q', '--out', out], { encoding: 'utf8' });
    if (r.status !== 0) {
      console.error(`${shapeId}/${paintId} HATA:\n${r.stderr || r.stdout}`);
      process.exit(1);
    }
    made++;
  }
  console.log(`${shapeId}: ${Object.keys(PAINTS).length} model hazır`);
}
console.log(`Toplam ${made} model üretildi → public/models`);
