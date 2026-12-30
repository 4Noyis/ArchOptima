import { mAll } from "@/i18n/core";
import { data } from "./data/ad-clicks";
import type { LevelDef } from "./types";

/** Reklam Tıklama Sayacı. Belge: docs/arena/levels/24-ad-clicks.md · İngilizcesi: src/i18n/en/levels/ad-clicks.json */
export const level: LevelDef | null = mAll<LevelDef>({
  id: "ad-clicks",
  data,
  title: "Reklam Tıklama Sayacı",
  blurb: "Her tıklama para demek. Bir kez say, zamanında say, gerekirse baştan say.",
  focus: "Olay zamanı, bekleme süresi (watermark) ve yeniden sayım",
  waves: ["İlk kampanyalar", "Sabırsız parmaklar", "Tren tünelden çıktı", "Formül yanlışmış", "Büyük maç"],

  dial: {
    on: "aggregator",
    title: "Geç tıklamaları bekleme süresi (watermark)",
    initial: "0s",
    options: [
      { id: "0s", label: "0 saniye", effect: "Sayılar anında görünür. Ama geç kalan tıklamalar hiç sayılmaz." },
      { id: "15s", label: "15 saniye", effect: "Tıklamaların neredeyse hepsi sayılır. Sayılar biraz geriden gelir." },
      { id: "5m", label: "5 dakika", effect: "Hiç eksik kalmaz. Ama reklamveren geçmişi görür: canlı grafik gecikme sınırını aşar." },
    ],
  },

  rules: [
    { damage: "lost", hint: "Tıklamaları alıp Kafka'ya ya da veritabanına yazacak bir metrik toplayıcı gerek.", why: "Tıklamaları karşılayan yoktu. İnsanlar tıkladı, sayaç sıfırda kaldı." },
    { damage: "duplicate", hint: "İki kez gelen tıklamayı tanımak için toplayıcıya ya da akış sayacına bağlı bir idempotency deposu gerek.", why: "Aynı tıklama iki kez geldi, iki kez sayıldı. Reklamveren ikisi için de fatura aldı." },
    { damage: "wrong", hint: "Tıklamayı yapıldığı dakikaya yazmak için Kafka'dan okuyup veritabanına yazan bir akış sayacı gerek.", why: "Geç gelen tıklamalar, ulaştıkları dakikaya yazıldı. Dünün faturası bu sabah değişti." },
    { damage: "lost", hint: "Akış sayacı hiç beklemiyor: geç gelen tıklamalar sayılmayacak.", why: "Tren tünelden çıktı, tıklamalar geldi, ama o dakika çoktan kapanmıştı. Tıklamaların %4'ü hiçbir yerde yok." },
    { damage: "wrong", hint: "Baştan saymak için ham tıklamaları tutan MinIO ile ondan okuyup veritabanına yazan bir yeniden hesaplama işi gerek.", why: "Formül bir hafta yanlıştı. Ham tıklamalar ya da onları yeniden sayacak iş yoktu, elde yalnız yanlış toplamlar kaldı." },
    { damage: "late", hint: "Akış sayacı beş dakika bekliyor: canlı grafik geçmişi gösterir.", why: "Canlı grafik beş dakika geriden geldi. Reklamveren kampanyayı durdurduğunda parası çoktan bitmişti." },
  ],

  // Sayaç tıklamaları Kafka'dan okur. Ham tıklama toplayıcıdan ya da Kafka'dan gelir; sayacın çıkışı artık yalnız toplamdır.
  worksWith: { collector: ["client"], kafka: ["client", "collector"], aggregator: ["kafka"], minio: ["kafka", "collector"], recompute: ["minio"], "idem-store": ["collector", "aggregator"] },
  // Her tıklama ve her toplam sonunda bir veritabanına yazılmalı.
  feeds: {
    collector: ["postgres", "cassandra", "kafka", "clickhouse"],
    kafka: ["postgres", "cassandra", "aggregator", "clickhouse"],
    aggregator: ["postgres", "cassandra", "clickhouse"],
    recompute: ["postgres", "cassandra", "clickhouse"],
  },

  cards: [
    {
      id: "checkpoints", category: "Kapasite", icon: "⟲", needs: ["aggregator"],
      title: "Saniyede bir kayıt noktası",
      benefit: "Çöken sayacın işi kaldığı yerden sürer; öteki sayaçlara fazladan yük binmez.",
      tradeoff: "İşi sürdürecek en az bir sayaç daha gerekir.",
      prerequisite: "Tahtada akış sayacı",
    },
    {
      id: "hot-ad", category: "Veri", icon: "⋔", needs: ["aggregator"], grant: { budget: 20 },
      title: "Çok tıklanan reklamı böl",
      benefit: "Çok tıklanan tek bir reklamı birkaç sayaç birlikte sayar. +$20 bütçe.",
      tradeoff: "Ara toplamların bir kez daha toplanması gerekir. Dalgaların yükü aynı kalır.",
      prerequisite: "Tahtada akış sayacı",
    },
  ],

  stars: { spent: 300, third: { text: "Hiçbir parça hiçbir dalgada %80'i aşmasın", ok: (f) => f.history.every((h) => h.bottleneck.util <= 0.8) } },

  story: {
    intro: [
      { text: "Soru: büyük maçta saniyede 184 istek geliyor, neredeyse hepsi tıklama. Her tıklama para." },
      { text: "Bütçen $120. 5 dalga gelecek, canlı grafik için sınır 320 ms." },
      { text: "14.59'da yapılan bir tıklama 15.01'de ulaştı. Hangi saate yazarsın?", mood: "idea" },
    ],
    answers: [
      { text: "Hiçbirine, geç kalmış", reply: "Reklamveren memnun. Patronun değil." },
      { text: "14.00'e, o saatte yapılmış", reply: "Doğru. Yapıldığı ana göre say, yavaş kalanları da biraz bekle.", good: true },
      { text: "15.00'e, o saatte ulaşmış", reply: "O zaman yavaş bir telefon, parayı bir faturadan ötekine taşır." },
    ],
    checkpoints: [
      {
        after: 2,
        intro: [{ text: "Bir dakikalık pencereyi kapatmadan önce ne kadar beklersin?", mood: "idea" }],
        answers: [
          { text: "Hiç beklemem", reply: "Hızlı ve yanlış. 25 telefondan biri biraz geç kalır." },
          { text: "Birkaç saniye, gerisini sonra düzeltirim", reply: "Güzel. Grafik hızlı olur, fatura da doğru.", good: true },
          { text: "Bütün telefonlar yanıt verene kadar", reply: "Bir tanesi gölün dibinde." },
        ],
      },
      {
        after: 3,
        intro: [{ text: "Formül bir haftadır yanlışmış. Şimdi sana ne gerekiyor?", mood: "idea" }],
        answers: [
          { text: "Ham tıklamalar", reply: "Evet. Toplamdan geriye, tek tek tıklamalara dönülmez.", good: true },
          { text: "Toplamların yedeği", reply: "Yanlış sayılar elinde iki kez olur." },
          { text: "Bir özür", reply: "O da gerekiyor. Ama önce ham tıklamalar." },
        ],
      },
    ],
    won: { text: "Canlı sayı ile fatura aynı. Reklamverenler artık fiyattan şikâyet ediyor. Bu iyiye işaret.", mood: "happy" },
    lost: { text: "Toplam ya yanlış ya da geç. Tek bir tıklamayı telefondan faturaya kadar izle: nerede kaybolduğunu ya da beklediğini görürsün.", mood: "worried" },
  },
});
