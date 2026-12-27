import { mAll } from "@/i18n/core";
import { data } from "./data/pastebin";
import type { LevelDef } from "./types";

/** Pastebin. Belge: docs/arena/levels/03-pastebin.md · İngilizcesi: src/i18n/en/levels/pastebin.json */
export const level: LevelDef | null = mAll<LevelDef>({
  id: "pastebin",
  data,
  title: "Pastebin",
  blurb: "Uzun metin veritabanında durunca her sorgu ağırlaşır. Metni başka yere koy.",
  focus: "Metni kaydından ayırmak, süresi dolanı silmek",
  waves: ["İlk kullanıcılar", "Uzun metinler", "Spam botları", "Gece yedeği", "Sızan log dosyası"],
  // Temizlik işi yalnız veritabanındaki kayıtları siler; metni ise MinIO'ya sunucu yazar. Başka parçaya bağlanınca boşta kalırlar.
  worksWith: { cleaner: ["sqlite", "mysql", "postgres"], minio: ["python", "node"] },

  rules: [],

  cards: [
    {
      id: "compress", category: "Veri", icon: "⇲",
      title: "Metin sıkıştırma",
      benefit: "Veritabanında duran metin sorguyu 2 kat değil, 1,5 kat ağırlaştırır.",
      tradeoff: "Metinler MinIO'daysa etkisi yok: veritabanında sıkıştıracak metin kalmamıştır.",
      prerequisite: "Yok",
    },
  ],

  stars: { spent: 215, third: { text: "PostgreSQL yerine MySQL ile bitir", ok: (f) => f.n("mysql") > 0 && f.n("postgres") === 0 } },

  story: {
    intro: [
      { text: "Soru: metin paylaşım sitesine saniyede 67 istek geliyor. Üçte bire yakını yeni metin." },
      { text: "Bütçen $120. 5 dalga gelecek, sınır 500 ms." },
      { text: "Metinlerin bazıları upuzun log dosyası. Onları nerede tutarsın?", mood: "idea" },
    ],
    answers: [
      { text: "Veritabanında, kaydın içinde", reply: "O zaman her sorgu koca metni de peşinden sürükler." },
      { text: "Nesne deposunda, kayıtta yalnız yolu", reply: "Güzel. Veritabanı küçük kalır, hızlı kalır.", good: true },
      { text: "Yalnız Redis'te", reply: "Bellek pahalıdır. Redis bir kez yeniden başlarsa metinler de gider." },
    ],
    checkpoints: [
      {
        after: 3,
        intro: [{ text: "Metinler bir gün sonra silinmeli. Kim silecek?", mood: "idea" }],
        answers: [
          { text: "Kullanıcının kendisi", reply: "O çoktan unuttu. Süreyi zaten bu yüzden koyduk." },
          { text: "Belirli aralıklarla çalışan bir iş", reply: "Doğru. Trafik azken süresi dolan kayıtları bulup siler.", good: true },
          { text: "Kimse, disk ucuz", reply: "Tablo büyür, her sorgu biraz daha yavaşlar." },
        ],
      },
    ],
    won: { text: "Her metin yerli yerinde. O log dosyasını kimin paylaştığını sormayacağım.", mood: "happy" },
    lost: { text: "Bir yerde sıra uzadı. Veritabanının okuma ve yazma yükünü karşılaştır.", mood: "worried" },
  },

  debrief: {
    intro: [{ text: "Bu bölümde yazmalar okumalardan çok can yaktı. Hangisi yazmalara hiç yer açmazdı?", mood: "idea" }],
    answers: [
      { text: "Bir okuma replikası", reply: "Doğru. O yalnız okumaları paylaşır. Her yazma yine tek birincile gider.", good: true },
      { text: "Nesne deposu", reply: "En büyük kazanç oydu." },
      { text: "Daha güçlü bir birincil", reply: "Faydası olur, ama parasıyla." },
    ],
  },
});
