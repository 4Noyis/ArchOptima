import { mAll } from "@/i18n/core";
import { data } from "./data/leaderboard";
import type { LevelDef } from "./types";

/** Skor Tablosu. Belge: docs/arena/levels/14-leaderboard.md · İngilizcesi: src/i18n/en/levels/leaderboard.json */
export const level: LevelDef | null = mAll<LevelDef>({
  id: "leaderboard",
  data,
  title: "Skor Tablosu",
  blurb: "Yüz bin oyuncu var. Hepsi sırasını hemen şimdi öğrenmek istiyor.",
  focus: "Sıralı küme, puan aralığına göre bölme ve puan kaydı",
  waves: ["İlk maçlar", "Çeyrek final", "İki lider", "Yarı final", "Sezon finali"],

  dial: {
    on: "zset",
    title: "Sıralı kümeyi bölme biçimi",
    initial: "one",
    options: [
      { id: "one", label: "Bölme, tek küme kalsın", effect: "Kolay. Ama bütün tablo tek kümede durur: ikinci bir küme alsan da yük hafiflemez." },
      { id: "hash", label: "Kullanıcıya göre (karma)", effect: "Yük eşit dağılır. Ama ilk 10 için bütün kümelere sorulur: birden çok küme varsa okumalar üç katına çıkar." },
      { id: "range", label: "Puan aralığına göre", effect: "Kümeler yükü paylaşır, ilk 10 tek kümede kalır. Sıra, kümedeki yer artı üstteki kümelerin oyuncu sayısıdır." },
    ],
  },

  rules: [
    { damage: "wrong", hint: "Puanlar eşitse kimin önde olduğu belli değil: sunuculara bağlı, puanları saatleriyle yazan bir Kafka gerek.", why: "İki oyuncunun puanı eşitti, kimin önce ulaştığı hiçbir yerde yazmıyordu. Tablo her yenilemede başka bir lider gösterdi." },
    { damage: "down", hint: "Sıralı küme çökecek: ona bağlı bir yedek ve tabloyu tamamlayacak puan kaydı (Kafka) gerek.", why: "Sıralı küme çöktü. Yerine geçecek yedek ya da tabloyu tamamlayacak puan kaydı yoktu. Yarı final tablosuz oynandı." },
  ],

  // Sırayı sunucular sorar; yalnız Kafka'dan beslenen küme kimseye yanıt vermez. Kafka da puanları veritabanına toplu yazar.
  worksWith: { zset: ["node", "go", "java"] },
  feeds: { kafka: ["cassandra", "postgres"] },

  cards: [
    {
      id: "top10", category: "Önbellek", icon: "⇈", needs: ["zset"],
      title: "İlk 10 bellekte",
      benefit: "Sunucular ilk 10'u bir saniye saklar: sıralı kümeden okumalar %40 azalır.",
      tradeoff: "İlk 10 bir saniye geriden gelebilir.",
      prerequisite: "Tahtada sıralı küme",
    },
    {
      id: "archive", category: "Veri", icon: "▣", needs: ["postgres", "cassandra"],
      title: "Sezon arşivi",
      benefit: "Eski sezonlar arşive taşınır: veritabanı okumaları %20 azalır.",
      tradeoff: "Geçen sezonun tablosu daha geç açılır.",
      prerequisite: "Tahtada veritabanı",
    },
  ],

  stars: {
    spent: 370,
    // Yarı finalde yükü yedek taşır, o da sayılır.
    third: { text: "Hiçbir sıralı küme %45'ten fazla dolmasın", ok: (f) => f.history.every((h) => Object.entries(h.loads).every(([part, l]) => !part.startsWith("zset") || l.util <= 0.45)) },
  },

  story: {
    intro: [
      { text: "Soru: sezon finalinde saniyede 105 istek geliyor. On istekten dördü yeni puan, gerisi sırasını soruyor." },
      { text: "Bütçen $155. 5 dalga gelecek, sınır 220 ms." },
      { text: "Yüz bin oyuncu arasında birinin sırasını nasıl bulursun?", mood: "idea" },
    ],
    answers: [
      { text: "Tabloyu saatte bir sıralarım", reply: "Herkes öğleden beri yedinci olduğuna çok sevinecek." },
      { text: "Oyuncuları hep sıralı tutarım", reply: "Evet. O zaman sıra sayılmaz, yalnızca bakılır.", good: true },
      { text: "SQL ile daha iyi oyuncuları sayarım", reply: "Her oyuncu için, her yenilemede. Sayım bitmeden final biter." },
    ],
    checkpoints: [
      {
        after: 2,
        intro: [{ text: "Finalde herkes ilk 10'a bakacak ve sıralı kümenin işi %50 artacak. Tek küme yetmez. Nasıl bölersin?", mood: "idea" }],
        answers: [
          { text: "Puan aralığına göre", reply: "Doğru. En iyiler aynı kümede durur, herkes de oraya bakar.", good: true },
          { text: "Kullanıcı numarasına göre", reply: "Yük eşit dağılır, ama ilk 10 artık bütün kümelere yayılmıştır." },
          { text: "Ülkeye göre", reply: "O zaman bir sürü küçük tablon olur, şampiyonun olmaz." },
        ],
      },
      {
        after: 3,
        intro: [{ text: "Sıralı küme bellekte duruyor. Makine yeniden başlayacak. Tablo nereden geri gelir?", mood: "idea" }],
        answers: [
          { text: "Sıfırdan başlar", reply: "Sezonu yeniden başlatmanın çok adil bir yolu. Pek sevilmez ama." },
          { text: "Ekran görüntüsünden", reply: "Bir tane vardı. Çeyrek finalden kalma." },
          { text: "Yedekten, gerekirse puan kaydından", reply: "Güzel. Biri hızlıdır, öteki eksiksiz.", good: true },
        ],
      },
    ],
    won: { text: "Final bitti, tablo doğru. İkinci olan yeniden sayım istiyor. Kayıtlar izin vermiyor.", mood: "happy" },
    lost: { text: "Top dönerken tablo durdu ya da yanlış lideri gösterdi. Tek bir puanı sahadan ekrana kadar izle.", mood: "worried" },
  },
});
