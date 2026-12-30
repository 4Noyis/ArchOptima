import { mAll } from "@/i18n/core";
import { data } from "./data/autocomplete";
import type { LevelDef } from "./types";

/** Arama Önerileri. Belge: docs/arena/levels/15-autocomplete.md · İngilizcesi: src/i18n/en/levels/autocomplete.json */
export const level: LevelDef | null = mAll<LevelDef>({
  id: "autocomplete",
  data,
  title: "Arama Önerileri",
  blurb: "Her harfe bir cevap, sonraki harften önce.",
  focus: "Hazır öneri listesi, arama kaydı ve kısa kuyruklar",
  waves: ["Arama kutusu yayında", "Yeni ürün adları", "Bir film fragmanı", "İndirim öncesi", "Kara Cuma"],

  rules: [
    { damage: "wrong", why: "Herkes filmin adını yazdı, kutu hiç önermedi: yeni aramalar listeye girmedi.", hint: "Yeni kelimeler için Kafka ile ona ve öneri önbelleğine bağlı bir öneri oluşturucu gerekir." },
  ],

  // Hazır listeyi sunucular okur, aramaları onlar kaydeder. Oluşturucu kaydı Kafka'dan alır, listeyi öneri önbelleğinde yeniler.
  worksWith: { "trie-cache": ["node", "go"], kafka: ["node", "go"], "trie-builder": ["kafka"] },
  feeds: { kafka: ["trie-builder"], "trie-builder": ["trie-cache"] },

  cards: [
    {
      id: "debounce", category: "Ağ", icon: "⌨",
      title: "Harfler arasında 50 ms bekle",
      benefit: "Hızlı yazanlar her harf için istek göndermez: istekler %30 azalır.",
      tradeoff: "Öneri 50 ms geç istenir; dalganın gecikmesi bunu saymaz.",
      prerequisite: "Yok",
    },
    {
      id: "longTtl", category: "Önbellek", icon: "◷", needs: ["cdn"],
      title: "Kenarda daha uzun sakla",
      benefit: "Öneriler CDN'de bir saat kalır: CDN'in yanıtladığı pay üçte bir artar.",
      tradeoff: "Kenardaki bir öneri bir saat eski olabilir.",
      prerequisite: "Tahtada CDN",
    },
  ],

  stars: { spent: 345, third: { text: "Son dalgada gecikme 85 ms'nin altında kalsın", ok: (f) => (f.history[4]?.latencyMs ?? Infinity) < 85 } },

  story: {
    intro: [
      { text: "Kara Cuma'da saniyede 150 istek gelecek: yazılan her harf için bir tane." },
      { text: "Bütçen $185. 5 dalga gelecek, sınır 150 ms." },
      { text: "Kullanıcı “te” yazdı. Beş öneri nereden gelsin?", mood: "idea" },
    ],
    answers: [
      { text: "Bütün ürün adlarında yapılan bir aramadan", reply: "O arama bitene kadar “televizyon” kelimesini kendisi yazar." },
      { text: "“te” için önceden hazırlanmış bir listeden", reply: "Evet. İş, o klavyenin başına oturmadan bitmişti.", good: true },
      { text: "Son satın aldığı üründen", reply: "Bir televizyon almış. İkincisine ihtiyacı yok." },
    ],
    checkpoints: [
      {
        after: 2,
        intro: [{ text: "Biten her arama, insanların ne istediğini söylüyor. Bunu nasıl sayarsın?", mood: "idea" }],
        answers: [
          { text: "Saymam", reply: "O zaman kutu hâlâ 2019'un gözdelerini önerir." },
          { text: "Bir kısmını kaydeder, sonra sayarım", reply: "Doğru. Aramaların onda biri de aynı ilk beşi verir.", good: true },
          { text: "Veritabanındaki sayacı hemen artırırım", reply: "Her aramaya bir yazma. Hem de 150 ms içinde cevap vermeye çalışırken." },
        ],
      },
      {
        after: 3,
        intro: [{ text: "Yeni öneri listesi hazır. Yayına nasıl girsin?", mood: "idea" }],
        answers: [
          { text: "İkinci bir liste kurar, sonra ona geçerim", reply: "Güzel. Bir an eskisi, bir an sonra yenisi.", good: true },
          { text: "Eskisini satır satır değiştiririm", reply: "Birkaç dakika boyunca harflerin yarısı başka bir yılda kalır." },
          { text: "Öğlen her şeyi yeniden başlatırım", reply: "Öğlen insanlar alışverişte." },
        ],
      },
    ],
    won: { text: "Kutu, insanların ne istediğini onlardan önce biliyor. Biraz ürkütücü. Ama çok hızlı.", mood: "happy" },
    lost: { text: "Kutunun söyleyecek işe yarar bir şeyi yoktu. Nedenini oku: cevap geç mi geldi, yoksa eski miydi?", mood: "worried" },
  },
});
