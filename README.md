# ArchOptima

**Kaynaklı mimari ve teslimat önerileri.** Sisteminizin dillerini, CI/CD ve güvenlik araçlarını,
ortamlarını (dev → test → UAT → prod) ve hedef altyapısını girin; ArchOptima sektör pratiklerine
dayanan **3–5 farklı karakterde** mimari öneri üretir. Her önerinin **neden** verildiği ve
**hangi kaynağa** (kitap bölümü, standart, bulut çerçevesi, mühendislik blogu) dayandığı gösterilir.

- 🧭 **Planlayıcı** — form değiştikçe öneriler anında güncellenir.
- 🎞️ **Canlı diyagram** — hat ve ortam topolojisi animasyonlu akar; "Akışı oynat" ile bir commit'in
  CI → güvenlik kapıları → registry → GitOps → ortamlar yolculuğu adım adım izlenir.
  **Düz** moda geçilebilir ve diyagram **Mermaid** olarak kopyalanıp indirilebilir.
- 📚 **Kaynak kütüphanesi** — `resources/` altında 80+ kaynak; her öneri bunlara bağlı.

## Hızlı başlangıç

```bash
npm install
npm run dev        # http://localhost:3000
```

| Komut | Açıklama |
| --- | --- |
| `npm run dev` | Katalogu derler ve geliştirme sunucusunu açar |
| `npm test` | Öneri motoru ve katalog testleri (Vitest) |
| `npm run catalog:check` | YAML şema + çapraz referans doğrulaması |
| `npm run links:check` | Kaynak URL'lerinin erişilebilirliği |
| `npm run typecheck` / `npm run lint` / `npm run build` | Kalite kapıları |

## Nasıl çalışır?

```
Profil (sihirbaz) ──► etiketler ──► desen eleme (requires/excludes)
                                  └► puanlama (sinyaller + kaynaklar)
                                  └► çeşitlendirme (her karakterden en iyisi, 3–5 öneri)
                                  └► aşamalara araç yerleştirme (mevcut ✓ / önerilen ✦)
                                  └► topoloji çizgesi ──► canlı diyagram / Mermaid
```

| Klasör | İçerik |
| --- | --- |
| `resources/*.yaml` | Kaynak kütüphanesi (kitap, standart, doküman, blog). Bkz. [resources/README.md](resources/README.md) |
| `catalog/technologies.yaml` | Seçilebilir araçlar; hangi hat yuvasını (slot) doldurdukları ve etiketleri |
| `catalog/stages.yaml` | Hat aşamaları; varsayılan araç önerileri ve kaynakları |
| `catalog/patterns/*.yaml` | Mimari desenler: uygunluk kuralları, sinyaller, aşamalar, artı/eksi, kaynakça |
| `src/lib/engine/` | Öneri motoru (saf TypeScript, test edilebilir) |
| `src/components/diagram/` | React Flow tabanlı animasyonlu/düz diyagram |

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

## Katkı

- Yeni **kaynak**: `resources/*.yaml` — içerik politikasına uyun (telifli metin kopyalanmaz).
- Yeni **desen**: `catalog/patterns/<id>.yaml` — her sinyal ve desen en az bir kaynağa bağlanmalı.
- `npm run catalog:check && npm test` geçmeden PR açmayın.

## Yol haritası

- [ ] Diyagramı PNG/SVG olarak dışa aktarma
- [ ] Profili URL/JSON olarak kaydetme ve paylaşma
- [ ] Önerilen hat için iskelet çıktılar (Jenkinsfile, GitHub Actions workflow, Argo CD Application)
- [ ] Daha fazla desen: çok bölgeli aktif-aktif, hibrit bulut, veri/ML hatları, mobil teslimat
- [ ] Serbest metinden profil çıkaran ve yalnızca katalog kaynaklarına dayanan LLM asistanı
- [ ] İngilizce arayüz (i18n)
