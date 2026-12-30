# ArchOptima

**Kaynaklı mimari ve teslimat önerileri.** Sisteminizin dillerini, CI/CD ve güvenlik araçlarını,
ortamlarını (dev → test → UAT → prod) ve hedef altyapısını girin; ArchOptima sektör pratiklerine
dayanan **3–5 farklı karakterde** mimari öneri üretir. Her önerinin **neden** verildiği ve
**hangi kaynağa** (kitap bölümü, standart, bulut çerçevesi, mühendislik blogu) dayandığı gösterilir.

- 🧭 **Planlayıcı** — form değiştikçe öneriler anında güncellenir.
- 🧊 **3D mimari görünüm (three.js)** — hat, izometrik bir mimari çizim gibi dört şerit
  (CI → tedarik zinciri → dağıtım/ortamlar → işletim) üzerinde logolu küplerle çizilir; depolar
  silindir, ortamlar daha büyük bloklar, onay kapıları alçak bloklardır. Bağlantılarda akan parçacıklar,
  "Akışı oynat" ile bir commit'in yolculuğu adım adım izlenir. **Bir küpe tıklayınca** açılan panelde
  aşamanın ne yaptığı, araçlar (mevcut/öneri), araç dokümanları, önceki/sonraki adımlar ve kaynakları
  görünür. Zemin noktalı defter sayfasıdır.
- ▭ **2D ve düz görünüm** — aynı topoloji React Flow ile 2D çizilir; **Düz** modda animasyon kapanır
  ve diyagram **Mermaid** olarak kopyalanıp indirilebilir.
- 🔎 **Aranabilir teknoloji seçici** — araçlar açılır kategorilerde; arama kutusu ad, kategori ve
  fayda metninde arar. Bir aracın üzerine gelince faydaları görünür (`catalog/tech-guidance.yaml`).
- ★ **En iyi uygulama önerileri** — dil ve kaynak kontrol sistemi seçilince, seçimlere (dil, SCM,
  hedef platform, uyumluluk) göre önerilen araçlar yıldızla işaretlenir; üzerine gelince neden
  önerildiği ve dayandığı kaynaklar görünür. Kurallar aynı YAML dosyasında, PR ile genişletilebilir.
- 🏷️ **Logolar** — formda, öneri kartlarında, araç envanterinde ve diyagram kartlarında araç/platform logoları.
- 📚 **Kaynak kütüphanesi** — `resources/` altında 170+ kaynak; her öneri bunlara bağlı.
- 🧩 **Sistem tasarımı** — uygulamanın çalışırken hangi bileşenlerden oluştuğunu hazır bir şablondan ya da boş
  tuvalden çizdiren düzenleyici ([ayrıntı](#sistem-tasarımı)).
- 🎮 **Mimari Arenası** — kaynaklardaki mimarileri oynayarak öğreten oyun: 27 bölüm ve bir öğretici
  ([ayrıntı](#mimari-arenası)).

## Hızlı başlangıç

```bash
npm install
npm run dev        # http://localhost:3000
```

| Komut | Açıklama |
| --- | --- |
| `npm run dev` | Katalogu derler ve geliştirme sunucusunu açar |
| `npm test` | Öneri motoru, katalog ve oyun testleri (Vitest) |
| `npm run catalog:check` | YAML şema + çapraz referans doğrulaması |
| `npm run links:check` | Kaynak URL'lerinin erişilebilirliği |
| `npm run obsidian:sync` | Kütüphaneyi Obsidian'daki `ArchOptima Kaynaklar` klasörüyle eşitler ([ayrıntı](resources/README.md#obsidian-ile-eşitleme)) |
| `npx tsx scripts/balance.ts levels` | Arena bölümlerinin denge ölçümleri (yaklaşık bir dakika) |
| `npm run typecheck` / `npm run lint` / `npm run build` | Kalite kapıları |

## Nasıl çalışır?

```
Profil (sihirbaz) ──► etiketler ──► 1. uygunluk filtresi (requires/excludes, puandan önce)
                                  └► 2. karar bağlamı: çalışma ortamı, model, artefakt (imaj / paket)
                                  └► 3. sıralama: sinyaller bağlama göre (girdi → etki → kaynak)
                                  └► çeşitlendirme (her karakterden en iyisi, 3–5 öneri)
                                  └► hat: aynı artefakt zinciri (paket/imaj → SBOM → imza → depo → dağıtım)
                                  └► önkoşullar ve varsayımlar (sağlandı / sağlanmıyor / doğrulama gerekli)
                                  └► topoloji çizgesi ──► canlı diyagram / Mermaid
```

### Tutarlılık kuralları

- Tüm metinler (alt başlık, özet, artı/eksi, aşama açıklaması) aynı karar bağlamından **koşullu** üretilir:
  `{ text, when }` varyantları ve `{artifact}`, `{envs}`, `{env}`, `{runtime}` yer tutucuları. Seçilmemiş
  bir dil hakkında metin çıkmaz.
- Yetenek ürün adından kesin çıkarılmaz: aracın asıl görevi `has:<yuva>`, yan yetenekleri `can:<yuva>` sayılır.
  Yan yetenekle doldurulan aşama "?" ile işaretlenir ve doğrulanacak varsayım olarak listelenir.
- Bilinmeyen bilgi "yok" sayılmaz (ör. mevcut küme: var / yok / bilmiyorum). Bilinmiyorsa öneride
  "doğrulama gerekli" ve açık soru çıkar.
- Ortama bağlı aşamalar (DAST) yalnız profildeki, prod olmayan bir ortama yerleşir; uygun ortam yoksa not düşülür.
- Puan **göreli uygunluktur** (olasılık / sertifika değildir); bileşenleri ve ham kural ifadeleri sonuçta gösterilir.
- Bu değişmezler `tests/scenarios.test.ts` içinde, `tests/fixtures/scenarios.ts` senaryolarıyla otomatik sınanır.

### Kural yönetişimi

Her desen ve öneri kuralı bir `review` bloğu taşır: `status` (`draft` / `expert-reviewed`), `owner`,
`reviewer`, `date`, `appliesTo`. `expert-reviewed` için gözden geçiren ve tarih zorunludur. Şu anda tüm
desenler **taslak** durumundadır. Katalog derlemesi bir içerik özeti (`version`) üretir; sonuç ekranında
gösterilir, böylece aynı girdinin sonucu kural değişikliği yüzünden mi değişti görülebilir. Araçlar için
"beyan edilen" (formda seçilen) ve "önerilen" ayrımı yapılır; ArchOptima doğrulanmış kanıt üretmez.

| Klasör | İçerik |
| --- | --- |
| `resources/*.yaml` | Kaynak kütüphanesi (kitap, standart, doküman, blog). Bkz. [resources/README.md](resources/README.md) |
| `catalog/technologies.yaml` | Seçilebilir araçlar; hangi hat yuvasını (slot) doldurdukları ve etiketleri |
| `catalog/stages.yaml` | Hat aşamaları; varsayılan araç önerileri ve kaynakları |
| `catalog/patterns/*.yaml` | Mimari desenler: uygunluk kuralları, sinyaller, aşamalar, artı/eksi, kaynakça |
| `src/lib/engine/` | Öneri motoru (saf TypeScript, test edilebilir) |
| `src/components/diagram3d/` | three.js / React Three Fiber 3D topoloji |
| `src/components/diagram/` | React Flow tabanlı 2D diyagram, ortak şeritli yerleşim |

### Desen karakterleri

Öneriler birbirinin kopyası olmasın diye her desenin bir karakteri vardır ve her karakterden en fazla
bir öneri seçilir: **Minimum değişiklik**, **Bulut-yerel**, **Güvenlik & uyumluluk**,
**Maliyet odaklı**, **Modernizasyon**, **Kurumsal platform**.

### Örnek senaryo

_.NET · Jenkins · SonarQube · Fortify · CrowdStrike · Argo CD_, on-prem Windows'tan AWS üzerinde
Kubernetes'e, BDDK/ISO 27001 kapsamında, `dev → test → uat → prod`:

1. **Güvenlik Kapılı DevSecOps Hattı** (96) — Jenkins → SonarQube kalite kapısı → Fortify SAST → SCA →
   imaj → CrowdStrike imaj taraması → SBOM → imza → ECR → ortam deposu → Argo CD → dev → test →
   DAST → UAT onayı → prod onayı → prod; CrowdStrike çalışma zamanı koruması.
2. **GitOps ile Kubernetes Teslimatı** (92)
3. **Strangler Fig ile Kademeli Modernizasyon** (80)
4. **İç Geliştirici Platformu** (65)
5. **Lift-and-Shift Taşıma** (60)

## Sistem tasarımı

Planlayıcı, kodun prod'a nasıl taşındığını tasarlar. `/system-design` sayfası ise uygulamanın **çalışırken** hangi
bileşenlerden oluştuğunu ve verinin nasıl aktığını gösterir: yük dengeleyici, önbellek, veritabanı, kuyruk, işçi.

- **20 hazır şablon:** sohbet, ödeme, haber akışı, video ve ötekiler. Hepsi kendi çizimimizdir ve dayandığı
  kaynakları listeler; kitap ve yazılardaki diyagramlar kopyalanmaz.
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

## Mimari Arenası

`/game` adresindeki oyunda bütçenize sığan bir sistem kurar, onu gelen trafik dalgalarından geçirirsiniz.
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
- **İlerleme yalnız tarayıcıda saklanır.** Maliyet ve kapasiteler oyun değeridir, ölçülmüş performans değildir.

| Klasör | İçerik |
| --- | --- |
| `src/lib/game/` | Oyun motoru: tahta, dalga hesabı, kartlar, hikâye (saf TypeScript) |
| `src/lib/game/levels/` | Bölümler: metinler ve kurallar `<id>.ts`, sayılar `data/<id>.ts` |
| `src/components/game/` | Oyunun arayüzü ve Mimar'ın pozları |
| `docs/arena/` | Tasarım belgeleri (İngilizce): [her bölümün dosyası ve kaynakları](docs/arena/levels/), [denge raporu](docs/arena/balance-report.md) |

## Tasarım

Sıcak, kâğıt benzeri nötrler ve terracotta/kil vurgu (`src/lib/theme.ts`, `src/app/globals.css`);
başlıklarda Fraunces, gövdede Geist.

Logolar [Simple Icons](https://simpleicons.org) (CC0-1.0) paketinden gelir ve yalnızca aracı tanımlamak
için kullanılır; markalar sahiplerinindir. Simple Icons'ta bulunmayan markalar (AWS, Azure, CrowdStrike,
Semgrep…) için logo taklit edilmez, marka renginde monogram gösterilir (`src/lib/logos.ts`).

## Katkı

- Yeni **kaynak**: `resources/*.yaml` — içerik politikasına uyun (telifli metin kopyalanmaz).
- Yeni **desen**: `catalog/patterns/<id>.yaml` — her sinyal ve desen en az bir kaynağa bağlanmalı.
- Yeni **sistem tasarımı şablonu**: `catalog/system-design/designs/<id>.yaml` — dosya adı `id` ile aynı olmalı.
- Yeni **arena bölümü**: [bölüm yazma rehberi](docs/arena/TEAM.md#how-to-write-a-level). `npm test`, bölümü tasarım
  belgesiyle ve gerçek motorla karşılaştırır; sayı değişirse belge de değişmeli.
- `npm run catalog:check && npm test` geçmeden PR açmayın.

## Yol haritası

**Bitenler**

- [x] İngilizce arayüz (i18n)
- [x] Mimari Arenası: 27 bölüm, bölüme özel katalog, sorular ve yıldızlar
- [x] Erişilemeyen kaynak adreslerini PR'larda bildirme (`npm run links:check`)

**Planlayıcı**

- [ ] Diyagramı PNG/SVG olarak dışa aktarma (şimdilik yalnız Mermaid)
- [ ] Profili URL/JSON olarak kaydetme ve paylaşma
- [ ] Önerilen hat için iskelet çıktılar (Jenkinsfile, GitHub Actions workflow, Argo CD Application)
- [ ] Serbest metinden profil çıkaran ve yalnızca katalog kaynaklarına dayanan LLM asistanı
- [ ] Ekip büyüklüğü, bütçe, erişilebilirlik ve sürüm sıklığı için "bilmiyorum" seçeneği (mevcut küme ve çoklu hedef sorularında var) ve eksik bilginin puana etkisinin gösterilmesi

**Katalog ve kaynaklar**

- [ ] Daha fazla desen: çok bölgeli aktif-aktif, hibrit bulut, veri/ML hatları, mobil teslimat
- [ ] Kaynaklarda bölüm düzeyinde bağlantı ve son erişim tarihi; erişilemeyen kaynağı kütüphanede işaretleme

**Doğrulama**

- [ ] Alan uzmanı incelemesi: desenleri ve öneri kurallarını gözden geçirip `review.status: expert-reviewed` yapmak; beklenen kararlar ve karşı örnekler matrisi
- [ ] 5–8 hedef kullanıcıyla görev bazlı kullanılabilirlik testi (profil seçme, çoklu hedef, eksik bilgiyi düzeltme, sonucu açıklama)
- [ ] Üretilen hatları güvenli bir test ortamında gerçekten çalıştırıp uygulanabilirliğini doğrulamak

## Diller (Türkçe / İngilizce)

Türkçe kökte (`/`), İngilizce `/en` altında yayınlanır. Kaynak dil Türkçedir; Türkçe metin çevirinin anahtarıdır.

- Arayüz ve motor: kodda `t("Türkçe metin {n}", { n })`, karşılıkları `src/i18n/en/*.json`; arena bölümleri `src/i18n/en/levels/*.json`
- Katalog ve kaynaklar: YAML Türkçe kalır, karşılıkları `catalog/i18n/en/*.json`
- `npm test` çevirisi eksik ya da `t()` dışında kalmış metni dosya ve satırıyla bildirir.
