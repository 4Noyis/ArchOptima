# ArchOptima Kaynak Kütüphanesi

ArchOptima'nın verdiği her öneri, bu klasördeki kaynaklardan en az birine bağlanır.
Kullanıcı bir önerinin **nereden geldiğini** ve **neden verildiğini** buradan görür.

| Dosya | İçerik |
| --- | --- |
| `books.yaml` | Sistem tasarımı, DevOps ve SRE kitapları (künye + özgün özet) |
| `frameworks.yaml` | AWS / Azure / Google Cloud çerçeveleri, taşıma rehberleri, 12-Factor, DORA |
| `security.yaml` | NIST, OWASP, SLSA, Sigstore, SBOM standartları |
| `delivery.yaml` | CI/CD, GitOps, sürüm stratejileri, araç dokümanları |
| `vendor-docs.yaml` | Ticari araçların (SonarQube, Fortify, CrowdStrike…) resmi dokümanları |
| `engineering-blogs.yaml` | Şirketlerin kamuya açık mühendislik yazıları ve topolojileri |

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
      note: "Bu bölümün önerilerle ilgili ana fikri"
```

Ardından doğrulayın:

```bash
npm run catalog:check   # şema + referans bütünlüğü
npm run links:check     # URL'lerin erişilebilirliği
```

Bir desen (`catalog/patterns/*.yaml`) kaynağa şöyle bağlanır:

```yaml
references:
  - resource: argocd-docs
    section: "Best Practices"
    why: "Kaynak kodu ve ortam manifestlerinin ayrı depolarda tutulmasını önerir."
```
