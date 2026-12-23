# 3D sahne: görseller, kaynaklar ve lisanslar

3D hat görünümü (fabrika otomasyonu metaforu) **yalnızca Three.js ilkelleriyle** çizilir:
`src/components/diagram3d/factory.tsx`. Projeye üçüncü taraf 3D model dosyası (GLB/glTF/FBX/OBJ)
eklenmedi, indirilmedi; bu nedenle şu anda atıf gerektiren bir 3D asset yoktur.

| Sahne öğesi | Anlamı (sahne modeli) | Geometri |
|---|---|---|
| İstasyon | Aşama / bölge (`SceneZone`) | Kaide + gövde kutusu; depo: silo silindiri; ortam: hangar kapılı blok; kapı: portal çerçeve |
| Makine | Araç (`SceneTool`), istasyonun üstünde | Logolu kutu; beyan: dolu, öneri: yarı saydam + kil kenar |
| Konveyör | Akış / commit / terfi bağlantısı (`SceneFlow`) | Bant + (Fabrika modunda) raylar; yön okları her modda |
| Sinyal hattı | Senkronizasyon / telemetri | Kesik çizgi; yük taşımaz |

Dekorasyon (raylar, kontrol panelleri, uyarı şeritleri, anten) "Ayrıntı: Sade" seçeneğiyle kapanır;
dar ekranda (< 640 px) varsayılan sadedir. Dekorasyon seçim almaz.

## İncelenen hazır asset kaynakları (20 Aralık 2026)

Sayfalar okundu; **hiçbir dosya indirilmedi**.

| Kaynak | Lisans (sayfada yazan) | Atıf | Not |
|---|---|---|---|
| Kenney — Factory Kit · https://kenney.nl/assets/factory-kit | CC0 1.0 ("CC0 License") | Gerekmez — https://kenney.nl/support: "Attribution is not required." | 140 asset. İndirmeden önce isteğe bağlı bağış ekranı var ("Continue without donating"). Sayfada dosya biçimi ve boyutu okunamadı; indirmeden önce canlı sayfada kontrol edilmeli. `https://kenney.nl/assets/conveyor-kit` adresi de aynı Factory Kit sayfasını gösteriyor. |
| Poly Pizza — "conveyor" araması · https://poly.pizza/search/conveyor | Arama sayfasında lisans görünmüyor | Bilinmiyor | Her modelin kendi sayfasında lisans ayrıca doğrulanmalı (CC0 / CC-BY olabilir). Kullanılmadı. |
| Quaternius · https://quaternius.com/packs/ | Okunamadı (HTTP 404) | — | Kullanılmadı. |

Kenney Factory Kit eklenecekse: kullanıcı onayıyla indirilir, yalnız gereken birkaç GLB `public/models/`
altına konur, drei `useGLTF` (mevcut bağımlılık) ile yüklenir; mevcut ilkel geometri yedek olarak kalır.
CC0 atıf istemez; yine de bu dosyaya kaynak ve sürüm notu eklenmelidir.

## Sınırlar

- Bu sahne bir **öneri görselleştirmesidir**; gerçek, kurulu, çalışan veya doğrulanmış bir hattı göstermez.
- Konveyör hareketi ve "Akışı oynat" yalnızca akış sırasını anlatır; gerçek çalışma süresi veya durum değildir.
