import { mAll } from "@/i18n/core";
import { data } from "./data/global-launch";
import type { LevelDef } from "./types";

/** Bir bölgenin kapandığı dalganın sırası, 0'dan başlar. */
const DARK = data.waves.findIndex((w) => w.event === "regionDown");

/** Küresel Lansman. Belge: docs/arena/levels/27-global-launch.md · İngilizcesi: src/i18n/en/levels/global-launch.json */
export const level: LevelDef | null = mAll<LevelDef>({
  id: "global-launch",
  data,
  title: "Küresel Lansman",
  blurb: "Öğrendiğin her şey, bu kez iki kıtada.",
  focus: "İki bölge, mesafe ve verinin kopyası",
  waves: ["Beta", "Basın günü", "Amerika uyanıyor", "İlk gece", "Yeni ana sayfa", "Bir bölge kararıyor", "Lansman günü"],
  // İkinci bölge sunucuların eşini çalıştırır, kopya da veritabanını izler: başka yere bağlanınca iş görmezler.
  worksWith: { "region-b": ["haproxy", "node", "go", "java"], "x-repl": ["postgres", "cassandra"], standby: ["postgres", "cassandra"] },
  feeds: { kafka: ["postgres", "cassandra"] },

  rules: [
    { damage: "late", hint: "Öteki kıta uyanıyor: önde bir coğrafi DNS ve sunuculara bağlı bir ikinci bölge gerekir.", why: "Amerika her tıklamada okyanusu geçti. Kimse sayfanın açılmasını beklemedi." },
    { damage: "down", hint: "Bir bölge kapanacak: ikinci bölge, coğrafi DNS ve veritabanına bağlı bölgeler arası replikasyon gerekir. Yoksa verinin tek kopyası o bölgeyle gider.", why: "Bir bölge karardı, öteki onun yerine geçemedi: orada ya sunucular ya da veri eksikti." },
  ],

  cards: [
    {
      id: "drill", category: "Ağ", icon: "⇄", needs: ["region-b"],
      title: "Bölge tatbikatı",
      benefit: "Geçiş önceden denendi: bir bölge kapanınca kullanıcılar ötekine 30 ms beklemeden geçer.",
      tradeoff: "Kapasite eklemez: ayakta kalan bölge yine herkesi taşımalı.",
      prerequisite: "Tahtada ikinci bölge",
    },
    {
      id: "sun", category: "Veri", icon: "☀", needs: ["region-b"],
      title: "Güneşi takip et",
      benefit: "Yedekleme, bölgenin uyuduğu saatte çalışır: veritabanı kapasitesi düşmez.",
      tradeoff: "Yalnız yedek gecesinde işe yarar.",
      prerequisite: "Tahtada ikinci bölge",
    },
  ],

  stars: { spent: 435, third: { text: "6. dalgada bir bölge kapalıyken 200 ms'nin altında kal", ok: ({ history }) => (history[DARK]?.latencyMs ?? Infinity) < 200 } },

  story: {
    intro: [
      { text: "Soru: küresel lansmanda saniyede 213 istek geliyor, yarısı başka bir kıtadan." },
      { text: "Bütçen $250. 7 dalga gelecek, sınır 260 ms." },
      { text: "Bir bölge tamamen çökecek. Öteki ne kadar büyük olmalı?", mood: "idea" },
    ],
    answers: [
      { text: "Yükün yarısı kadar, iki tane var", reply: "Biri gidene kadar. Sonra kullanıcılarının yarısı da gider." },
      { text: "Herkesi taşıyacak kadar", reply: "Doğru. Boş yer israf gibi görünür. İsraf olmadığı güne kadar.", good: true },
      { text: "Fark etmez, CDN yardım eder", reply: "Resimlerde yardım eder. Sipariş alamaz." },
    ],
    checkpoints: [
      {
        after: 2,
        intro: [{ text: "Amerika'daki kullanıcılar Avrupa'dakilerden uzun bekliyor. Sunucularda yer var. Ne işe yarar?", mood: "idea" }],
        answers: [
          { text: "Daha hızlı bir veritabanı", reply: "Birkaç milisaniye kazandırır. Yol 90 ms sürüyor." },
          { text: "Amerika'da sunucular", reply: "Evet. Işığı hızlandıramazsın. Yolu kısaltabilirsin.", good: true },
          { text: "Avrupa'da daha çok sunucu", reply: "Hızlı olurlar. Ama yine okyanusun öbür yanında." },
        ],
      },
      {
        after: 4,
        intro: [{ text: "B bölgesine verinin bir kopyası konuyor. Bir kullanıcı orada yazıyor. Yazma nereye gitsin?", mood: "idea" }],
        answers: [
          { text: "Birincile, kopya onu izlesin", reply: "Güzel. Yazmanın tek evi olur. Kopya bir an geriden gelir.", good: true },
          { text: "Kopyaya, daha yakın", reply: "O zaman iki kopyanın iki ayrı doğrusu olur, seçmek de sana kalır." },
          { text: "Aynı anda ikisine birden", reply: "O zaman her yazma okyanusu bekler, hem de iki kez." },
        ],
      },
    ],
    won: { text: "İki kıtada yayındasın. Biri bir saat karanlıkta kaldı. Kimse fark etmedi. Ben fark ettim.", mood: "happy" },
    lost: { text: "Lansman yolda takıldı. Mesafe mi, kapasite mi, eksik bir kopya mı? Dalgaya bak.", mood: "worried" },
  },
});
