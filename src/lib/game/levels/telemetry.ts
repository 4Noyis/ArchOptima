import { mAll } from "@/i18n/core";
import { data } from "./data/telemetry";
import type { LevelDef } from "./types";

/** Cihaz Telemetrisi. Belge: docs/arena/levels/13-telemetry.md · İngilizcesi: src/i18n/en/levels/telemetry.json */
export const level: LevelDef | null = mAll<LevelDef>({
  id: "telemetry",
  data,
  title: "Cihaz Telemetrisi",
  blurb: "Makinelerden durmadan küçük sayılar gelir. İçlerinden biri önemlidir.",
  focus: "Zaman serisi veritabanı, toplu yazma ve eski veriyi özetleme",
  waves: ["Yeni sensörler", "12. fabrika sustu", "Biri seri numarasını etiket yaptı", "Veritabanı dosyalarını birleştiriyor", "Sıcak hava dalgası"],

  rules: [
    { damage: "lost", hint: "Makinelerin verisini alıp veritabanına yazacak bir metrik toplayıcı gerek.", why: "Ölçümleri toplayan yoktu. Hepsi makinelerde kaldı, makineler de eskisini silip yenisini yazdı." },
    { damage: "late", hint: "Bir fabrika susarsa nöbetçiyi arayacak, veritabanına bağlı bir alarm motoru gerek.", why: "12. fabrika sustu, kimse fark etmedi. Haberi akşam servisinin şoförü getirdi." },
    { damage: "lost", hint: "Veritabanı yavaşlayınca ölçümler beklesin: toplayıcı ile veritabanı arasında bir Kafka gerek.", why: "Veritabanı yavaşladı, ölçümlerin bekleyecek yeri yoktu. Grafikte artık üç saatlik bir boşluk var." },
    { damage: "late", hint: "Sıcak hava dalgasında kuralları çalıştıracak, veritabanına bağlı bir alarm motoru gerek.", why: "Sıcaklık bütün fabrikalarda yükseldi, kuralları çalıştıran yoktu. Telefon yine de çaldı: arayan itfaiyeydi." },
  ],

  // Alarm motoru ile özetleme görevi veriyi veritabanından okur; toplayıcı makinelerden, Kafka toplayıcıdan beslenir (toplayıcısız kurulumu ilk kural kaybettirir).
  worksWith: { alerting: ["influxdb", "cassandra", "postgres"], downsampler: ["influxdb", "cassandra", "postgres"], collector: ["client"], kafka: ["client", "collector"] },
  // Ölçümler yolun sonunda bir veritabanına varmalı; özetleme görevine ya da alarm motoruna verilen veri hiçbir yere yazılmaz.
  feeds: { collector: ["postgres", "kafka", "influxdb", "cassandra"], kafka: ["postgres", "influxdb", "cassandra"] },

  cards: [
    {
      id: "labels", category: "Veri", icon: "✂",
      title: "Gereksiz etiketleri sil",
      benefit: "Etiket patlaması yazma yükünü artırmaz.",
      tradeoff: "Grafikler artık seri numarasına göre ayrılamaz.",
      prerequisite: "Yok",
    },
    {
      id: "batch500", category: "Veri", icon: "▤", needs: ["collector"],
      title: "500'lük paketler",
      benefit: "Veritabanının yazma yükü %20 azalır.",
      tradeoff: "Ölçümler paket dolana kadar bekler; grafik biraz geriden gelir.",
      prerequisite: "Tahtada metrik toplayıcı",
    },
  ],

  stars: { spent: 175, third: { text: "Sorgular hiçbir dalgada 120 ms'yi geçmesin", ok: (f) => f.history.every((h) => h.latencyMs <= 120) } },

  story: {
    intro: [
      { text: "Soru: kırk fabrikadaki makineler saniyede 174 istek yolluyor. 100 isteğin 95'i yazma, panolar arada bir okuyor." },
      { text: "Bütçen $100. 5 dalga gelecek, sorgular için sınır 500 ms." },
      { text: "Hangi veritabanını seçersin?", mood: "idea" },
    ],
    answers: [
      { text: "Redis, en hızlısı o", reply: "Daha önce sorulmuş olanı hızlı okur. Burada gelenlerin neredeyse hepsi yazma." },
      { text: "PostgreSQL, zaman sütununda indeksle", reply: "Tek fabrika için iyi bir başlangıç. Sende kırk tane var." },
      { text: "Bir zaman serisi veritabanı", reply: "Doğru. Sırayla yazar, zaman aralığına göre sorgular. Başka bir isteği yok.", good: true },
    ],
    checkpoints: [
      {
        after: 1,
        intro: [{ text: "12. fabrikadan artık hiç veri gelmiyor, ama alarm da çalmıyor. Neden?", mood: "idea" }],
        answers: [
          { text: "Eşik çok yüksek", reply: "Eşikle karşılaştıracak bir değer yok ki." },
          { text: "Veri yoksa sorun da yoktur", reply: "Ya da fabrika yoktur." },
          { text: "Kural yalnız gelen değerlere bakıyor", reply: "Aynen öyle. Sessizliğin kendi alarmı olmalı.", good: true },
        ],
      },
      {
        after: 3,
        intro: [{ text: "“Geçen yıl” grafikleri yavaş açılıyor. Eski veriyi ne yaparsın?", mood: "idea" }],
        answers: [
          { text: "Saniyelerin yerine saatlik ortalamaları saklarım", reply: "Güzel. Eğri aynı görünür, maliyeti çok daha küçük olur.", good: true },
          { text: "Silerim", reply: "O zaman “geçen yaz da böyle miydi?” sorusunun cevabı kalmaz." },
          { text: "Daha hızlı bir veritabanı alırım", reply: "Daha hızlısı da her grafik için bütün yılı baştan okur." },
        ],
      },
    ],
    won: { text: "Bütün sayılar kayıtlı. Kimse bakmayacak, ama yeşil olduklarını biliyoruz.", mood: "happy" },
    lost: { text: "Ya ölçüm eksik ya da alarm geç geldi. Veriyi makineden nöbetçiye kadar izle: nerede durduğunu ya da biriktiğini bul.", mood: "worried" },
  },
});
