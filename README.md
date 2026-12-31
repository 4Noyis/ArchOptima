# ArchOptima

**Sistem mimarisini oynayarak öğreten açık kaynaklı oyun.** Bütçenize sığan bir sistem kurar, onu gelen trafik
dalgalarından geçirirsiniz. Her bölüm gerçek bir mimariyi öğretir ve hangi kaynağa dayandığını gösterir.

- 🎮 **Mimari Arenası:** 27 bölüm ve bir öğretici ([ayrıntı](#mimari-arenası)).
- 🧩 **Tasarım masası:** 20 hazır mimariyi açın ya da boş tuvalde kendi sisteminizi çizin
  ([ayrıntı](#tasarım-masası)).
- 📚 **Kaynaklar:** kitaplar, standartlar, belgeler ve mühendislik yazıları; 170'ten fazla kaynak
  ([ayrıntı](resources/README.md)).

Arayüz Türkçe ve İngilizcedir.

## Hızlı başlangıç

```bash
npm install
npm run dev        # http://localhost:3000
```

| Komut | Açıklama |
| --- | --- |
| `npm run dev` | Kataloğu derler ve geliştirme sunucusunu açar |
| `npm test` | Oyun, katalog ve çeviri testleri (Vitest) |
| `npm run catalog:check` | YAML şema + çapraz referans doğrulaması |
| `npm run links:check` | Kaynak URL'lerinin erişilebilirliği |
| `npm run obsidian:sync` | Kütüphaneyi Obsidian'daki `ArchOptima Kaynaklar` klasörüyle eşitler ([ayrıntı](resources/README.md#obsidian-ile-eşitleme)) |
| `npx tsx scripts/balance.ts levels` | Arena bölümlerinin denge ölçümleri (yaklaşık bir dakika) |
| `npm run typecheck` / `npm run lint` / `npm run build` | Kalite kapıları |

## Mimari Arenası

Ana sayfadaki oyunda bütçenize sığan bir sistem kurar, onu gelen trafik dalgalarından geçirirsiniz.
Anlatıcı Mimar yol gösterir ve soru sorar. Her bölüm başka bir mimariyi öğretir.

| Kademe | Bölüm | Ne ister? |
| --- | --- | --- |
| Kolay | 6 | Tek istek yolu; darboğazı bulup gidermek |
| Orta | 7 | İkinci bir yol: kuyruk, doğrudan yükleme, açık bağlantı |
| Zor | 7 | Birkaç yol birden; biri tam doğru olmalı, bütçe dar |
| Uzman | 7 | Parçalar arızalanırken doğru kalmak; hız tek başına yetmez |

- **Katalog bölüme özeldir.** Yeni araçlar, tanıdık araçlar ve doğru görünüp pahalıya gelen tuzak parçalar içerir.
- **Bir tur:** parçaları tahtaya koyup bağlayın, tahmine bakın, dalgayı başlatın. Geçerseniz bütçe ve bir kart
  kazanırsınız. Bazı dalgalardan sonra gelen soruya ilk seferde doğru cevap vermek $10 kazandırır.
- **Üç yıldız:** bütün dalgaları geçmek, para sınırının altında kalmak ve bölüme özel hedefi tutturmak
  (Kişisel Blog ile öğreticide yıldız yoktur).
- **Kaynaklar:** bölüm bitince o mimarinin dayandığı yazılar ve belgeler listelenir.
- **İlerleme yalnız tarayıcıda saklanır.** Maliyet ve kapasiteler oyun değeridir, ölçülmüş performans değildir.

| Klasör | İçerik |
| --- | --- |
| `src/lib/game/` | Oyun motoru: tahta, dalga hesabı, kartlar, hikâye (saf TypeScript) |
| `src/lib/game/levels/` | Bölümler: metinler ve kurallar `<id>.ts`, sayılar `data/<id>.ts` |
| `src/components/game/` | Oyunun arayüzü ve Mimar'ın pozları |
| `docs/arena/` | Tasarım belgeleri (İngilizce): [her bölümün dosyası ve kaynakları](docs/arena/levels/), [denge raporu](docs/arena/balance-report.md) |

## Tasarım masası

`/system-design` sayfasında oyunun kuralları ve bütçesi olmadan çizersiniz: bir uygulama çalışırken hangi
bileşenlerden oluşur, veri aralarında nasıl akar? Yük dengeleyici, önbellek, veritabanı, kuyruk, işçi.

- **20 hazır şablon:** sohbet, ödeme, haber akışı, video ve ötekiler. Hepsi kendi çizimimizdir ve dayandığı
  kaynakları listeler; kitap ve yazılardaki diyagramlar kopyalanmaz.
- **Arenadan:** kazandığınız tahtayı bölüm sonundaki “Tasarım masasında aç” düğmesiyle burada açın. Aynı işi yapan
  parçalar tek kartta toplanır (×3).
- **Düzenleme:** bileşen ekleyin, taşıyın ve bağlayın; 2D haritada ya da 3D görünümde inceleyin.
- **Denetim:** sık yapılan hataları ve eksikleri bildirir: veri katmanına doğrudan bağlanan istemci, tüketicisi
  olmayan kuyruk, tek kopya veritabanı gibi.
- **Saklama:** değişiklikler yalnız tarayıcıda kalır. Çizim JSON olarak indirilir, Mermaid olarak kopyalanır.

| Klasör | İçerik |
| --- | --- |
| `catalog/system-design/designs/*.yaml` | Şablonlar: gereksinimler, bileşenler, bağlantılar, kaynakça |
| `catalog/system-design/tools.yaml` | Bileşenlere yerleştirilebilen araçlar |
| `src/lib/sd/` | Çizimin modeli, denetim kuralları ve Mermaid çıktısı |
| `src/components/sd/` | Düzenleyicinin arayüzü |

## Kaynaklar ve katalog

Kaynaklar `resources/*.yaml` dosyalarında durur: künye, bölüm adı ve kendi cümlelerimizle yazılmış kısa özet. Telifli
metin kopyalanmaz. `npm run catalog:build` bunları şablonlarla birlikte doğrular ve uygulamanın okuduğu
`src/generated/catalog.json` dosyasını üretir; bilinmeyen bir kaynağa atıf varsa derleme durur.

## Tasarım

Görünümün adı **Kesim matı**: her sayfa bir mimarın maket masasıdır. Zemin petrol yeşili kesim matı, üstündeki her
parça kalınlığı görünen beyaz maket kartonudur; sarı yalnız sıradaki adımı ve cetveli gösterir. Yazı tipi Barlow.
Kurallar ve karşıtlık sınırları [docs/tema.md](docs/tema.md) içinde, renkler `src/lib/theme.ts` ve `src/app/globals.css`
dosyalarında durur.

Logolar [Simple Icons](https://simpleicons.org) (CC0-1.0) paketinden gelir ve yalnızca aracı tanımlamak
için kullanılır; markalar sahiplerinindir. Simple Icons'ta bulunmayan markalar (AWS, Azure, Memcached…) için
logo taklit edilmez, marka renginde monogram gösterilir.

## Katkı

- Yeni **arena bölümü**: [bölüm yazma rehberi](docs/arena/TEAM.md#how-to-write-a-level). `npm test`, bölümü tasarım
  belgesiyle ve gerçek motorla karşılaştırır; sayı değişirse belge de değişmeli.
- Yeni **tasarım masası şablonu**: `catalog/system-design/designs/<id>.yaml`. Dosya adı `id` ile aynı olmalı.
- Yeni **kaynak**: `resources/*.yaml`. İçerik politikasına uyun: telifli metin kopyalanmaz.
- `npm run catalog:check && npm test` geçmeden PR açmayın.

## Yol haritası

**Bitenler**

- [x] İngilizce arayüz (i18n)
- [x] Mimari Arenası: 27 bölüm, bölüme özel katalog, sorular ve yıldızlar
- [x] Bölüm sonunda o mimarinin kaynakları
- [x] Kazanılan tahtayı tasarım masasında açma
- [x] Erişilemeyen kaynak adreslerini PR'larda bildirme (`npm run links:check`)

**Arena**

- [ ] 5–8 oyuncuyla kullanılabilirlik testi: öğretici, ilk üç bölüm, kaybedince ne yapacağını anlama
- [ ] Yeni bölümler: hibrit bulut, veri ve makine öğrenmesi hatları, mobil teslimat

**Kaynaklar**

- [ ] Kaynaklarda bölüm düzeyinde bağlantı ve son erişim tarihi; erişilemeyen kaynağı kütüphanede işaretleme
- [ ] Alan uzmanı incelemesi: tasarım masasının şablonlarını ve uyarılarını gözden geçirip `review.status: expert-reviewed` yapmak

> İlk sürümdeki CI/CD planlayıcısı 31 Aralık 2026'da kaldırıldı. Kodu git geçmişinde duruyor (`9d3a837`).

## Diller (Türkçe / İngilizce)

Türkçe kökte (`/`), İngilizce `/en` altında yayınlanır. Kaynak dil Türkçedir; Türkçe metin çevirinin anahtarıdır.

- Arayüz ve oyun: kodda `t("Türkçe metin {n}", { n })`, karşılıkları `src/i18n/en/*.json`; arena bölümleri `src/i18n/en/levels/*.json`
- Katalog ve kaynaklar: YAML Türkçe kalır, karşılıkları `catalog/i18n/en/*.json`
- `npm test` çevirisi eksik ya da `t()` dışında kalmış metni dosya ve satırıyla bildirir.
