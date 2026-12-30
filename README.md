# CITY DRIVE 3D

OpenStreetMap + uydu görüntüsü + Cesium ile gerçek şehirlerde 3D açık dünya araba oyunu.

- Sürüm: **v1.3.0**
- Depo: https://github.com/ahmetburaksahintr-cmd/CITY-DRIVE-3D

## Neler var?

### Araçlar
- **27 araç**, 5 gövde tipi: GT Coupe, Spor Coupe (muscle), SUV, Sedan, Hatchback.
- **16 renkli gökkuşağı paleti**: kırmızı, turuncu, sarı, lime, yeşil, turkuaz, gök mavisi, mavi, indigo, mor, magenta, pembe, altın, gümüş, beyaz, siyah.
- Her aracın kendi motoru, şanzımanı, ağırlığı, tutuşu, freni ve dönüşü var. Menüde 0-100, son hız, tork, ağırlık, çekiş ve 6 istatistik çubuğu canlı gösterilir.
- İstenen araç için boya değiştirilebilir (5 gövde × 16 renk = 80 hazır GLB model).
- Oyun durdurulup menüden araç ve boya sürüş sırasında değiştirilebilir.

### Sürüş ve fizik
- Özel 2D bisiklet modeli: kayma açıları, lastik tutunma sınırı, yaw limiti, ağırlık transferi hissi, ağırlık merkezi, çekiş dağılımı (önden / arkadan / 4x4), manuel ve otomatik vites, el freni, devir kesici.
- **Klavye kalibrasyonu**: A/D tuşuna kısa basmak artık küçük bir dönüş yapar. Direksiyon yumuşak artar, bırakınca hızlıca kendine toplar. Menüden 4 ayar yapılabilir: direksiyon hızı, kendine toplama, dönüş yardımı, hız hassasiyeti (varsayılana dönme düğmesi var).
- Yağmurda yol tutunması %72'ye düşer: hızlanma yavaşlar, fren mesafesi ~%18 uzar, virajlarda araç kayar. Yağmur sonrası tutunma %86'dır.
- Klavye ve kontrolcü (PlayStation / Xbox) desteği.

### Kokpit (iç görünüm) — V tuşu
- Sürücü gözü hizasından gerçek iç görünüm: torpido, deri dikişli ambiyans şeridi, havalandırma menfezleri, A sütunları, dikiz aynası.
- **Direksiyon** gerçek dönüş açısıyla döner; arkasında **F1 vites kulakçıkları** (+ yukarı, − aşağı) vardır ve vites değişince parlar.
- **Dijital gösterge ekranı**: devir saati yayı ve kırmızı bölge, büyük vites, hız, devir sayısı, 9 ışıklı vites değiştirme uyarısı, OTO/MAN, EL FRENİ / GERİ / KAYMA / ISLAK uyarıları.
- **Ortadaki büyük ekran**: canlı OSM haritası (araç oku, kuzey pusulası, konum etiketi), vites, hız, devir çubuğu, yön (pusula + derece), yol tutuş yüzdesi, saat ve hava durumu.
- **Yolcu ekranı**: mesafe, süre, ortalama hız, en yüksek hız, G-metre, gaz / fren / direksiyon çubukları, hava ve tutuş.
- Orta konsolda P R N D / OTO-MAN vites şeridi, dörtlü flaşör ve motor düğmesi.

### Dünya (Cesium + OpenStreetMap + uydu)
- Harita görünümü: **Uydu + Harita** (Esri World Imagery + sokak/bölge etiketleri), **Uydu**, **Sokak Haritası** (OSM).
- Overpass API'den sürekli akan gerçek veriler:
  - 3D binalar (yükseklik ve kat etiketlerine göre, 16 renkli cephe paleti)
  - yollar (tipe göre stil ve genişlik)
  - **köprüler**: yükseltilmiş güverte, ayaklar, korkuluklar; uzun köprülerde iki kule ve asma halatlar
  - **otobüs/metrobüs durakları**: çatılı, camlı, banklı ve tabelalı duraklar
  - **otoparklar**: asfalt zemin ve park halinde araçlar
  - parklar, su alanları, ağaçlar, duvar/çit/bariyerler
- 20 şehir kısayolu (Türkiye + dünya) ve dünya genelinde adres arama (Nominatim). "Konumum" düğmesi kendi konumunu seçer.
- 7 saat: Sabaha Karşı, Sabah, Öğle, Öğleden Sonra, Akşamüstü, Gün Batımı, Gece (gerçek güneş konumu, gölgeler, yıldızlı gece).
- 5 hava durumu: Açık, Parçalı Bulutlu, Sisli, Yağmurlu, Yağmur Sonrası (sis, ışık, ekran yağmuru ve yol tutunması birlikte değişir).
- 3 grafik kalitesi: Düşük, Orta, Yüksek (çözünürlük, gölge, FXAA, doku detayı, ışık parlaması/bloom).

## Kontroller

| Tuş | Görev |
| --- | --- |
| W / S | Gaz / Fren (durunca S geri vites) |
| A / D | Direksiyon |
| E / Q | Vites yükselt / düşür (manuel) |
| M | Otomatik ↔ Manuel |
| Boşluk | El freni |
| V | Kamera: Takip → Kokpit (iç görünüm) → Kaput → Tur |
| C | Kamera mesafesi: Yakın → Normal → Uzak |
| T | Saati değiştir |
| Y | Hava durumunu değiştir |
| R | Aracı en yakın yola koy |
| H | Yardım |
| Esc | Menü (araç, boya, saat, hava, harita, kalite, kalibrasyon) |

Kontrolcü: sol çubuk direksiyon, RT/LT gaz/fren, RB/LB vites, A/Cross el freni, Y/Üçgen otomatik-manuel, X/Kare kamera, B/Daire kamera mesafesi, Back/Share yola koy, Start/Options menü.

## Çalıştırma

```bash
bun install
bun run dev        # http://127.0.0.1:5173
bun run build
bun run typecheck
```

Gereken: internet bağlantısı (karolar, Overpass, Nominatim). Oturum açma veya API anahtarı gerekmez.

## Araç modelleri (Bob)

Modeller Bob ile pipe betiklerinden üretilir (`tools/bob/tm_*.pipe` = gövde şablonları).

```bash
bun tools/bob/gen_models.mjs            # 5 gövde × 16 renk = 80 GLB
bun tools/bob/gen_models.mjs --only suv # sadece bir gövde
bob eval tools/bob/tm_sedan.pipe --fast --render out.png --size 960x600 -q  # önizleme
```

Renk veya şablon değişince `src/cars.ts` içindeki `PAINTS` listesi ile `tools/bob/gen_models.mjs` içindeki `PAINTS` aynı tutulmalıdır.

## Testler

```bash
bun tools/sim_test.ts                          # tüm araçların 0-100 / son hızı, klavye direksiyonu, ıslak fren
bun tools/overpass_test.ts [lat] [lon] [yarıçap] # Overpass sorgusu ve gelen veri sayıları
```

## Sürümler

- **v1.0.0** — İlk oyun: OSM binaları/yolları, 3 temel araç, fizik, kameralar, HUD, arama, kalite ayarları, klavye + kontrolcü.
- **v1.1.0** — Bob ile çok malzemeli GLB araçlar (Teal GT, Crimson GT, Pearl SUV), gün ışığı/gün batımı.
- **v1.2.0** — Klavye direksiyon kalibrasyonu ve dönüş yardımı, 27 araç + 16 renk + 5 gövde, araç/boya menüsü ve sürüşte araç değiştirme, uydu + OSM haritası, köprüler, duraklar, otoparklar, parklar, su, ağaçlar, bariyerler, 7 saat, 5 hava durumu, ıslak zemin fiziği, bloom.
- **v1.3.0** — Kokpit kamerası: direksiyon, F1 vites kulakçıkları, dijital gösterge paneli, haritalı orta ekran, yolcu bilgi ekranı, G-metre ve yolculuk bilgileri.

## Veri kaynakları

- Harita ve yapı verisi © OpenStreetMap katkıcıları (ODbL)
- Uydu görüntüsü ve etiketler © Esri, Maxar, Earthstar Geographics
- 3D motor: CesiumJS
- Araç modelleri: Bob
