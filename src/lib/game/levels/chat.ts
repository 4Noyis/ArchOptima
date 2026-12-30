import { mAll } from "@/i18n/core";
import type { WaveResult } from "../simulation";
import { data } from "./data/chat";
import type { LevelDef } from "./types";

/** İki geçidin saati tıpatıp aynı olmaz: ikinci geçitten sonra sırayı yalnız ortak kimlikler korur. */
const inOrder = ({ loads }: WaveResult) => {
  const ids = Object.keys(loads);
  return ids.filter((id) => id.startsWith("ws-gateway-")).length < 2 || ids.some((id) => id.startsWith("snowflake-"));
};

/** Sohbet Uygulaması. Belge: docs/arena/levels/11-chat.md · İngilizcesi: src/i18n/en/levels/chat.json */
export const level: LevelDef | null = mAll<LevelDef>({
  id: "chat",
  data,
  title: "Sohbet Uygulaması",
  blurb: "“Yeni mesaj var mı?” diye sormayı bırak. Hattı açık tut.",
  focus: "Açık bağlantı, pub/sub ve zamana göre sıralanan kimlikler",
  waves: ["Yurt dışındaki arkadaşlar", "Bağlantı önizlemeleri", "Grup sohbetleri", "Okundu bilgileri", "Bayram kutlamaları"],

  rules: [
    { damage: "lost", hint: "Aynı odadakiler farklı ağ geçitlerinde, mesajı hepsine ileten yok: bir NATS ve ondan ağ geçitlerine bağlantı gerekir.", why: "Mesajı bütün odaya birden ileten parça yoktu: odanın bir kısmı hiçbir şey duymadı." },
    { damage: "wrong", hint: "Mesajların ortak bir sırası yok: ağ geçidine ya da sunucuya bağlı bir kimlik üretici gerekir.", why: "Her geçit kendi saatine baktı. Cevaplar, sorulardan önce göründü." },
  ],

  // Kimliği mesajı yazan ister: ağ geçidi ya da sunucu.
  worksWith: { snowflake: ["ws-gateway", "node", "go"] },
  // NATS mesajı ağ geçitlerine iletmiyorsa odanın yarısı yine bir şey duymaz.
  feeds: { nats: ["ws-gateway"] },

  cards: [
    {
      id: "jitter", category: "Ağ", icon: "⇝", needs: ["ws-gateway"],
      title: "Dağınık yeniden bağlanma",
      benefit: "Çöken geçidin kullanıcıları 5 saniyeye yayılarak döner: yeniden bağlanma fırtınasında bir geçit eksik yeter.",
      tradeoff: "Hattı kopanlar birkaç saniye mesaj alamaz.",
      prerequisite: "Tahtada WebSocket ağ geçidi",
    },
    {
      id: "typing", category: "Kapasite", icon: "…", needs: ["ws-gateway"],
      title: "“Yazıyor…” bilgisi kapalı",
      benefit: "Mesajlar %15 azalır: NATS'e, kimlik üreticiye ve veritabanı yazmalarına daha az iş düşer.",
      tradeoff: "Kimse karşısındakinin yazmakta olduğunu göremez.",
      prerequisite: "Tahtada WebSocket ağ geçidi",
    },
  ],

  stars: { spent: 345, third: { text: "Hiçbir mesajın sırası bozulmasın (ikinci ağ geçidinden sonra kimlik üretici her dalgada çalışsın)", ok: (f) => f.history.every(inOrder) } },

  story: {
    intro: [
      { text: "Soru: bir sohbet uygulaması en yoğun anda saniyede 63 istek bekliyor. On istekten altısı yeni mesaj." },
      { text: "Bütçen $200. 5 dalga gelecek, sınır 280 ms." },
      { text: "Telefon, yeni mesaj geldiğini nereden öğrensin?", mood: "idea" },
    ],
    answers: [
      { text: "Her saniye sorar", reply: "Bin telefon, saniyede bin soru. Çoğu da boşuna." },
      { text: "Sunucu, açık duran bağlantıdan gönderir", reply: "Evet. Soru yok, bekleme yok.", good: true },
      { text: "E-postayla", reply: "Klasik yöntem. Cevaplar haftaya salı gelir." },
    ],
    checkpoints: [
      {
        after: 2,
        intro: [{ text: "Ayşe 1. ağ geçidinde, Burak 2. geçitte. Ayşe yazdı. Mesaj Burak'a nasıl ulaşır?", mood: "idea" }],
        answers: [
          { text: "1. geçit yayınlar, bütün geçitler dinler", reply: "Doğru. Pub/sub, Burak neredeyse onu bulur.", good: true },
          { text: "Burak sayfayı yeniler", reply: "O zaman yine sorup dururuz, bu kez elle." },
          { text: "Herkesi tek geçide toplarım", reply: "Bir geçit 800 bağlantı alır. Çökerse de herkesi birden götürür." },
        ],
      },
      {
        after: 4,
        intro: [{ text: "Yüzlerce kullanıcılı bir ağ geçidi çökecek. Neyi hazırlarsın?", mood: "idea" }],
        answers: [
          { text: "Hiçbir şeyi, kendileri yeniden bağlanır", reply: "Bağlanırlar. Hepsi birden, ayakta kalan geçitlere. Orada yer var mı?" },
          { text: "Daha hızlı bir veritabanını", reply: "Veritabanının ruhu duymaz. Yığılma kapıda olur." },
          { text: "Öteki geçitlerde boş yer", reply: "Güzel. Fırtına kapıyı açık bulur.", good: true },
        ],
      },
    ],
    won: { text: "Bütün kutlamalar ulaştı. Güllü resimlerden kimse seni sorumlu tutamaz.", mood: "happy" },
    lost: { text: "Sohbet dağıldı. Mesajlar geç mi geldi, sırası mı bozuldu, hiç mi varmadı? Önce ona karar ver.", mood: "worried" },
  },
});
