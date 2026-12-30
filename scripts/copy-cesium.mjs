// CesiumJS'in statik dosyalarını (Workers, ThirdParty, Assets, Widgets) public/cesium içine kopyalar.
// Bu klasör .gitignore içindedir; `bun install` sonrasında otomatik çalışır.
import { cpSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'node_modules', 'cesium', 'Build', 'Cesium');
const dst = join(root, 'public', 'cesium');

if (!existsSync(src)) {
  console.error('Cesium paketi bulunamadı. Önce "bun install" çalıştır.');
  process.exit(1);
}

for (const dir of ['Workers', 'ThirdParty', 'Assets', 'Widgets']) {
  const from = join(src, dir);
  const to = join(dst, dir);
  if (!existsSync(from)) continue;
  rmSync(to, { recursive: true, force: true });
  mkdirSync(dst, { recursive: true });
  cpSync(from, to, { recursive: true });
}
console.log('Cesium statik dosyaları kopyalandı: public/cesium');
