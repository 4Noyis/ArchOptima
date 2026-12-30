# ArchOptima Kaynak Kütüphanesi

Arenadaki bölümler ve tasarım masasındaki şablonlar bu klasördeki kaynaklara dayanır; kalanlar ek okuma içindir.
Oyuncu bir mimarinin **nereden geldiğini** buradan görür.

| Dosya | İçerik |
| --- | --- |
| `books.yaml` | Sistem tasarımı, DevOps ve SRE kitapları (künye + özgün özet) |
| `frameworks.yaml` | AWS / Azure / Google Cloud çerçeveleri, taşıma rehberleri, 12-Factor, DORA |
| `security.yaml` | NIST, OWASP, SLSA, Sigstore, SBOM standartları |
| `delivery.yaml` | CI/CD, GitOps, sürüm stratejileri, araç dokümanları |
| `vendor-docs.yaml` | Ticari araçların (SonarQube, Fortify, CrowdStrike…) resmi dokümanları |
| `engineering-blogs.yaml` | Şirketlerin kamuya açık mühendislik yazıları ve topolojileri |
| `system-design.yaml` | Sistem tasarımı rehberleri ve bulut desenleri |
| `cloud-native.yaml` | Kubernetes, konteyner ve bulut temelleri |
| `web-data.yaml` | HTTP, REST, diller ve zaman serisi verisi |
| `obsidian.yaml` | Obsidian'dan içe alınanlar (`npm run obsidian:sync` üretir; ilk eklemede oluşur) |

## İçerik politikası

1. **Telifli içerik kopyalanmaz.** Kitaplardan alıntı, tablo veya şekil konmaz. Yalnızca
   künye, bölüm/kısım adı ve katkıcının **kendi cümleleriyle** yazdığı kısa özet bulunur.
2. **Bölüm referansı emin olunmadan yazılmaz.** Emin değilseniz `section` alanını genel
   bırakın (ör. "Ortam yönetimi üzerine bölümler") — yanlış sayfa numarası, hiç numara
   olmamasından kötüdür.
3. **Açık kaynakları tercih edin.** `access` alanı: `open` (açık erişim), `free-online`
   (ücretsiz okunabilir ama telifli), `proprietary` (satın alınması gerekir).
4. Lisans biliniyorsa `license` alanına yazın (ör. `CC BY 4.0`, `Apache 2.0`).
5. URL'ler `https` olmalı ve kalıcı olmalı (kısaltılmış link yok).

## Yeni kaynak ekleme

```yaml
- id: kebab-case-benzersiz-id
  title: "Kaynağın tam adı"
  type: book | framework | reference-architecture | standard | guide | tool-doc | article | engineering-blog | whitepaper | ebook | research | methodology | pattern
  authors: [Ad Soyad]          # opsiyonel
  publisher: Yayıncı            # opsiyonel
  year: 2024                    # opsiyonel
  url: https://...
  access: open | free-online | proprietary
  license: "..."               # opsiyonel
  topics: [gitops, devsecops]
  summary: >
    Kendi cümlelerinizle 2-3 cümlelik özet.
  keyPoints:                    # opsiyonel
    - section: "Bölüm / başlık"
      note: "Bu bölümün ana fikri, kendi cümlenizle"
```

Ardından doğrulayın:

```bash
npm run catalog:check   # şema + referans bütünlüğü
npm run links:check     # URL'lerin erişilebilirliği
```

Tasarım masasının bir şablonu (`catalog/system-design/designs/*.yaml`) kaynağa şöyle bağlanır:

```yaml
refs:
  - resource: bytebytego-sdi-course
    section: "Distributed Message Queue"
    why: "Bölümler, aracılar, tüketici grupları ve teslim garantisi."
```

Bir arena bölümü iki yerde bağlanır: tasarım belgesinin başındaki `sources` listesi ile "Sources" tablosu
(`docs/arena/levels/*.md`) ve oyunun okuduğu `src/lib/game/levels/sources.ts`. `npm test` ikisini karşılaştırır.

## Obsidian ile eşitleme

```bash
npm run obsidian:sync              # iki yönlü eşitle
npm run obsidian:sync -- --dry-run # yalnızca ne olacağını göster
```

Obsidian'da açık olan kasada `ArchOptima Kaynaklar` klasörünü kullanır; başka hiçbir notu okumaz ve
değiştirmez. Başka kasa için `OBSIDIAN_VAULT=/yol` verin.

- **Kütüphane → Obsidian:** Her kaynak, başlığı not adı ve linki `url` özelliği olan bir nottur.
  `Kaynaklar.md` hepsini kategoriye göre başlık + link olarak listeler. İşaretli bölümün dışına
  yazdığınız notlar korunur; hiçbir not silinmez.
- **Obsidian → kütüphane:** `Yeni kaynaklar.md` içine `- [Başlık](https://...)` satırı ekleyin veya
  klasöre `url` özelliği olan bir not koyun. Link kütüphanede varsa eşleşir, yoksa
  `obsidian.yaml` dosyasına eklenir. İsteğe bağlı not özellikleri: `summary`, `topics`.
- Depo herkese açık: commit etmeden önce `obsidian.yaml` içeriğine bakın. Kendi yazdığınız Türkçe
  özet ve başlıkların İngilizcesi `catalog/i18n/en/resources.json` dosyasına eklenmeli.
