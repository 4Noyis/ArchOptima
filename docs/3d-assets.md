# 3D sahneler: görseller, kaynaklar ve lisanslar

3D görünümler **yalnızca Three.js ilkelleriyle** (kutu, silindir, küre, halka, düzlem) çizilir. Projeye üçüncü
taraf 3D model dosyası (GLB/glTF/FBX/OBJ) eklenmedi, indirilmedi; bu nedenle şu anda atıf gerektiren bir 3D
asset yoktur.

| Sahne | Dosya | Çizilen |
|---|---|---|
| Sistem tasarımı düzenleyicisi | `src/components/sd/SdScene3D.tsx` | Bileşenler makine; istek ve veri bağlantıları yönü belli konveyör bandı; asenkron, replikasyon ve yönetim bağlantıları kesikli sinyal hattı |
| Mimari Arenası | `src/components/game/scene3d.tsx` (modeller `isoModels.ts`, sahne `Board3D.tsx`) | Altıgen yuvalı zemin, düz gölgeli bileşen modelleri, etiketler ve paketler |

Zemin, etiket ve logo dokuları dosyadan yüklenmez, tarayıcıda tuvale çizilir. Logolar Simple Icons (CC0)
paketindendir; orada olmayan marka taklit edilmez, harf rozeti gösterilir.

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

## Sınır

Sistem tasarımı sahnesi bir **tasarım görselleştirmesidir**: bantların hareketi yalnız yönü anlatır, çalışan bir
sistemi ya da ölçülmüş trafiği göstermez.
