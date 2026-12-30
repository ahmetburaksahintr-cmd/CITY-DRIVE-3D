# CITY DRIVE 3D

OpenStreetMap + CesiumJS ile gerçek şehirlerde 3D açık dünya araba oyunu.

Bir şehir, mahalle, cadde veya kendi adresini ara. Oyun o bölgenin OpenStreetMap verisini (binalar ve yollar) Overpass API ile çeker, binaları 3D olarak yükseltir ve gerçek yolların üzerinde sürmeni sağlar. Harita karoları OpenStreetMap'ten gelir. 3D araç modelleri Bob (`github.com/bndrwe/bob`) ile üretilmiştir.

## Sürümler

- **v1.1.0** — Videodaki (İstanbul Yolları) turkuaz GT'den esinlenen yeni nesil araç modelleri: Bob ile loft tabanlı akıcı gövdeler, koyu cam kabin, 10 kollu jantlar, sarı/kırmızı kaliperler, LED farlar ve stop barları. Yeni araçlar: **Teal GT** (turkuaz), **Crimson GT** (kırmızı coupe, arka kanatlı), **Pearl SUV** (inci beyazı). Ayrıca güneş ışığı, araç gölgesi ve **Saat: Gündüz / Gün batımı** seçimi eklendi.
- **v1.0.0** — İlk sürüm: Cesium + OpenStreetMap tabanlı 3D şehir, Overpass ile bina/yol akışı, 3 araç (Şehir Hatchesi, Spor Coupe, SUV 4x4), gerçekçi araç fiziği, otomatik/manuel vites, 3 kamera modu, Düşük/Orta/Yüksek grafik ayarı, klavye + kontrolcü desteği, adres arama ve konum seçimi.

## Araçlar

| Araç | Model dosyası | Kaynak |
| --- | --- | --- |
| Teal GT | `public/models/car_teal.glb` | `tools/bob/gt_teal.pipe` |
| Crimson GT | `public/models/car_crimson.glb` | `tools/bob/gt_crimson.pipe` |
| Pearl SUV | `public/models/car_pearl.glb` | `tools/bob/gt_pearl.pipe` |

Modelleri yeniden üretmek için (Bob kurulu olmalı):

```bash
bob eval tools/bob/gt_teal.pipe --scene -q --out public/models/car_teal.glb
bob eval tools/bob/gt_crimson.pipe --scene -q --out public/models/car_crimson.glb
bob eval tools/bob/gt_pearl.pipe --scene -q --out public/models/car_pearl.glb
```

## Kurulum ve çalıştırma

Ön koşul: [Bun](https://bun.sh) (veya Node.js 22+).

```bash
bun install        # bağımlılıklar + Cesium statik dosyaları public/cesium içine kopyalanır
bun run dev        # http://127.0.0.1:5173
bun run build      # dist/ üretir
bun run typecheck
```

## Kontroller

| Tuş | Görev |
| --- | --- |
| W / S | Gaz / Fren (dururken S geri vites) |
| A / D | Direksiyon |
| E / Q | Vites yükselt / düşür (manuel mod) |
| M | Otomatik ↔ Manuel vites |
| Boşluk | El freni |
| V | Kamera: Takip → Kaput → Tur |
| C | Kamera mesafesi: Yakın → Normal → Uzak |
| R | Aracı en yakın yola koy |
| H | Yardım |
| Esc | Menü (araç, grafik, yeni konum) |

Kontrolcü: Sol çubuk direksiyon, RT/LT gaz/fren, RB/LB vites, A/Cross el freni, Y/Üçgen otomatik, X/Kare kamera, B/Daire mesafe, Back/Share sıfırla, Start menü.

## Teknoloji

- **CesiumJS** — 3D dünya, kamera, model ve primitif çizimi
- **OpenStreetMap** — harita karoları; Overpass API ile bina ve yol verisi
- **Nominatim** — adres/şehir arama
- **Bob** — 3D araç modelleri (`tools/bob/gt_*.pipe` → `public/models/car_*.glb`)
- **Vite + TypeScript**

## Notlar

- Harita karoları ve Overpass/Nominatim istekleri internet ister.
- `public/cesium` klasörü üretilmiştir ve depoya eklenmez; `bun install` ile yeniden oluşur.
- Veri lisansı: © OpenStreetMap katkıcıları (ODbL).
