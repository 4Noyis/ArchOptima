import { mAll } from "@/i18n/core";
import type { WaveResult } from "../simulation";
import { data } from "./data/news-feed";
import type { LevelDef } from "./types";

/** Dalga 10 saniye sürer, kuyruk 10 saniye daha boşalır: işçiler %50 doluysa iş, dalgayla birlikte biter. */
const doneInWave = (wave: WaveResult | undefined) => !!wave && Object.entries(wave.loads).every(([id, { util }]) => !id.startsWith("fanout-") || util <= 0.5);

/** Haber Akışı. Belge: docs/arena/levels/09-news-feed.md · İngilizcesi: src/i18n/en/levels/news-feed.json */
export const level: LevelDef | null = mAll<LevelDef>({
  id: "news-feed",
  data,
  title: "Haber Akışı",
  blurb: "Her akışı önceden hazırla. Ünlülerin gönderileri hariç.",
  focus: "Gönderiyi akışlara yaymak: yazarken mi, okurken mi?",
  waves: ["Sabah haberleri", "Haber toplayan botlar", "Yeni akış algoritması", "Ünlü bir isim geldi", "Son dakika haberi"],

  dial: {
    on: "fanout",
    title: "Yeni gönderinin akışlara ulaşma yolu",
    initial: "push",
    options: [
      { id: "push", label: "Herkese kopyala", effect: "Akışı açmak tek okuma. Ama ünlü bir hesap katılınca kopyalama işi 8 katına çıkar." },
      { id: "pull", label: "Açılınca topla", effect: "Kopyalama işi yok. Ama her akış açılışı veritabanından 5 okuma ister." },
      { id: "hybrid", label: "Karma", effect: "Gönderiler kopyalanır, ünlülerinki akış açılırken eklenir. Veritabanı okumaları %20 artar." },
    ],
  },

  rules: [
    { damage: "late", hint: "Akışları önceden hazırlayan yok: RabbitMQ'dan iş alan bir yayma işçisi, ona bağlı bir Neo4j ve akışları yazacağı bir Redis gerekir.", why: "Akışlar önceden hazırlanmadı: her açılışta gönderiler tek tek arandı, haber okura geç ulaştı." },
  ],

  // Yayma işçisi işini RabbitMQ'dan alır; takipçileri Neo4j'ye soran da odur.
  // Hazırlanan akışlar Redis'te durur: oraya işçi yazmıyorsa okunacak bir şey de yoktur.
  worksWith: { fanout: ["rabbitmq"], neo4j: ["fanout"], redis: ["fanout"] },
  feeds: { rabbitmq: ["fanout"] },

  cards: [
    {
      id: "active", category: "Kapasite", icon: "◐", needs: ["fanout"],
      title: "Yalnız etkin kullanıcılar",
      benefit: "30 gündür girmeyenlerin akışına kopya gitmez: kopyalama işi %40 azalır.",
      tradeoff: "Uzun aradan sonra dönen kullanıcının ilk akışı geç açılır.",
      prerequisite: "Tahtada yayma işçisi",
    },
    {
      id: "feed200", category: "Önbellek", icon: "≣", needs: ["redis"], cacheHit: 0.05,
      title: "Akış uzunluğu 200",
      benefit: "Her akışta en çok 200 gönderi kimliği durur. Redis'e daha çok kullanıcının akışı sığar: önbellek isabeti +5 puan.",
      tradeoff: "Akışında 200 gönderiden geriye inen kullanıcı, veritabanını bekler.",
      prerequisite: "Tahtada Redis",
    },
  ],

  stars: { spent: 310, third: { text: "Ünlünün geldiği dalgada her gönderi, dalga bitmeden akışlara ulaşsın (yayma işçileri en çok %50 dolu)", ok: (f) => doneInWave(f.history[3]) } },

  story: {
    intro: [
      { text: "Soru: son dakika haberi düştü, saniyede 80 istek geliyor. Neredeyse onda dokuzu kişisel bir akış açıyor." },
      { text: "Bütçen $220. 5 dalga gelecek, sınır 400 ms." },
      { text: "Her akış farklı. Hızlı açılmasını nasıl sağlarsın?", mood: "idea" },
    ],
    answers: [
      { text: "Kullanıcı açınca hazırlarım", reply: "O beklerken sen 300 arkadaşının gönderilerini ararsın." },
      { text: "Önceden, biri gönderi paylaşınca hazırlarım", reply: "Doğru. Akışı açmak o zaman tek bir okumadır.", good: true },
      { text: "Tek bir ana sayfayı herkes için saklarım", reply: "Hızlı, ucuz ve herkes için yanlış." },
    ],
    checkpoints: [
      {
        after: 3,
        intro: [{ text: "Beş milyon takipçili bir ünlü katılıyor. Onun gönderileri ne olacak?", mood: "idea" }],
        answers: [
          { text: "Günde bir gönderiyle sınırlarım", reply: "Daha kuyruk boşalmadan avukatı arar." },
          { text: "Kopyalamam, akış açılırken eklerim", reply: "Evet. Hayranlarına bir okuma fazla, sisteme sel yok.", good: true },
          { text: "Beş milyon akışa tek tek kopyalarım", reply: "Dakikalar sürer, öteki bütün gönderiler de arkasında bekler." },
        ],
      },
    ],
    won: { text: "Manşet patladı, sayfa patlamadı. Editör artık ünlem işaretlerini saklıyor.", mood: "happy" },
    lost: { text: "Haber, kimse görmeden eskidi. En dolu parçaya bak, sonra say: bir akış kaç okumayla açılıyor, bir gönderi kaç akışa kopyalanıyor?", mood: "worried" },
  },

  debrief: {
    intro: [{ text: "Akış önbelleğinde ne saklarsın?", mood: "idea" }],
    answers: [
      { text: "Yalnız gönderi kimliklerini", reply: "Doğru. Az yer tutar, hep güncel kalır.", good: true },
      { text: "Gönderilerin tamamını", reply: "O zaman düzenlenen bir gönderiyi binlerce akışta düzeltmen gerekir." },
      { text: "Hazır HTML'i", reply: "O zaman her tasarım değişikliği önbelleği boşaltır." },
    ],
  },
});
