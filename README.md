# CITY DRIVE 3D

OpenStreetMap + CesiumJS ile gerçek şehirlerde 3D açık dünya araba oyunu.

Bir şehir, mahalle, cadde veya kendi adresini ara. Oyun o bölgenin OpenStreetMap verisini (binalar ve yollar) Overpass API ile çeker, binaları 3D olarak yükseltir ve gerçek yolların üzerinde sürmeni sağlar. Harita karoları OpenStreetMap'ten gelir. 3D araç modelleri Bob (`github.com/bndrwe/bob`) ile üretilmiştir.

## Sürümler

- **v1.0.0** — İlk sürüm: Cesium + OpenStreetMap tabanlı 3D şehir, Overpass ile bina/yol akışı, 3 araç (Şehir Hatchesi, Spor Coupe, SUV 4x4), gerçekçi araç fiziği, otomatik/manuel vites, 3 kamera modu, Düşük/Orta/Yüksek grafik ayarı, klavye + kontrolcü desteği, adres arama ve konum seçimi.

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
- **Bob** — 3D araç modelleri (`tools/bob/*.pipe` → `public/models/*.glb`)
- **Vite + TypeScript**

## Notlar

- Harita karoları ve Overpass/Nominatim istekleri internet ister.
- `public/cesium` klasörü üretilmiştir ve depoya eklenmez; `bun install` ile yeniden oluşur.
- Veri lisansı: © OpenStreetMap katkıcıları (ODbL).
