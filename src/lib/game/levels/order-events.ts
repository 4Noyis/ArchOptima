import { mAll } from "@/i18n/core";
import type { WaveResult } from "../simulation";
import { data } from "./data/order-events";
import type { LevelDef } from "./types";

/** Dalga 10 saniye sürer, kuyruk 10 saniye daha boşalır: işçiler %50 doluysa son sipariş dalgayla birlikte biter. */
const doneInWave = ({ loads }: WaveResult) => Object.entries(loads).every(([id, { util }]) => !id.startsWith("order-worker-") || util <= 0.5);

/** Sipariş Olayları. Belge: docs/arena/levels/23-order-events.md · İngilizcesi: src/i18n/en/levels/order-events.json */
export const level: LevelDef | null = mAll<LevelDef>({
  id: "order-events",
  data,
  title: "Sipariş Olayları",
  blurb: "Dört servis, tek sipariş. Hepsini birden kapsayan bir işlem ise yok.",
  focus: "Outbox, olay günlüğü ve saga",
  waves: ["Dört servis", "Olay kuyruğu yeniden başlıyor", "Kargo uyuyor", "Kart hayır dedi", "Hepsini baştan oku"],

  rules: [
    { damage: "lost", hint: "Kuyruk kapanınca olaylar kaybolur: PostgreSQL'deki olayları Kafka'ya gönderen bir outbox aktarıcı ve onları Kafka'dan alan bir sipariş işçisi gerekir.", why: "Kuyruk yeniden başlarken olayları saklayan yoktu: öteki servisler bazı siparişleri hiç duymadı." },
    { damage: "down", hint: "Kargo kapalıyken siparişin durumunu gösterecek yer yok: olayları tutan bir Kafka ve sunuculara bağlı bir Redis gerekir.", why: "Kargo servisi uyudu, siparişin durumunu ondan başka bilen yoktu. Alıcılar hata sayfasına baktı." },
    { damage: "wrong", hint: "Ödeme reddedilince ayrılan stoğu geri verecek kimse yok: sunucuya ya da Kafka'ya bağlı bir saga orkestratörü gerekir.", why: "Ödeme reddedildi, ayrılan stok geri verilmedi. Depo, kimsenin alamadığı mallarla doldu." },
    { damage: "duplicate", hint: "İşlenmiş olayları hatırlayan yok: sipariş işçisine bağlı bir idempotency deposu gerekir.", why: "Olaylar baştan okundu, bitmiş siparişler bir daha işlendi. Bazı paketler iki kez yola çıktı." },
  ],

  // Olay önce siparişle birlikte PostgreSQL'e yazılır; aktarıcı onu Kafka'ya, Kafka da işçiye verir.
  worksWith: {
    "outbox-relay": ["postgres"],
    kafka: ["outbox-relay"],
    "order-worker": ["kafka"],
    saga: ["node", "go", "kafka", "order-worker"],
    "idem-store": ["order-worker"],
    redis: ["node", "go"],
  },
  feeds: { kafka: ["order-worker"] },

  cards: [
    {
      id: "schema", category: "Veri", icon: "≡", needs: ["kafka"], grant: { budget: 20 },
      title: "Şema kaydı",
      benefit: "Biçimi değişen bir olay, onu okuyan servisleri bozamaz. +$20 bütçe.",
      tradeoff: "Bu bölümde biçimi değişen olay yok: dalgaların yükünü değiştirmez.",
      prerequisite: "Tahtada Kafka",
    },
    {
      id: "compact", category: "Kapasite", icon: "⊟", needs: ["kafka"],
      title: "Sıkıştırılmış konu",
      benefit: "Baştan okurken her siparişin yalnız son hali okunur: işçilere düşen fazladan iş %60 yerine %30 olur.",
      tradeoff: "Olaylar baştan okunmadıkça etkisi yok.",
      prerequisite: "Tahtada Kafka",
    },
  ],

  stars: { spent: 350, third: { text: "Her sipariş, dalga bitmeden “yola çıktı” ya da “parası iade edildi” desin (sipariş işçileri en çok %50 dolu)", ok: (f) => f.history.every(doneInWave) } },

  story: {
    intro: [
      { text: "Soru: mağazaya en yoğun anda saniyede 61 istek geliyor. On istekten üçü, dört servise iş çıkaran bir sipariş." },
      { text: "Bütçen $195. 5 dalga gelecek, sınır 240 ms." },
      { text: "Sipariş kaydedildi. Öteki üç servis bunu nereden öğrensin?", mood: "idea" },
    ],
    answers: [
      { text: "Sipariş servisi onları sırayla arar", reply: "O zaman hızı en yavaşı belirler. Biri uyuyorsa hepsi bekler." },
      { text: "Bir olay yayınlar, onlar da dinler", reply: "Evet. Kimin dinlediğini bilmesi bile gerekmez.", good: true },
      { text: "Bizim veritabanımızı okurlar", reply: "O zaman adı değişen tek bir sütun, dört ekipte arıza olur." },
    ],
    checkpoints: [
      {
        after: 1,
        intro: [{ text: "Sipariş veritabanında. Ama sunucu, olayı gönderemeden çöktü. Bunu nasıl önlersin?", mood: "idea" }],
        answers: [
          { text: "Olayı aynı işlemde yazarım, oradan gönderilir", reply: "Doğru. Ya ikisi ya hiçbiri. Gerisi aktarıcının işi.", good: true },
          { text: "Daha az çökerim", reply: "Bunu işletim kılavuzuna not ediyorum." },
          { text: "Önce olayı gönderirim", reply: "O zaman belki hiç olmayan siparişleri duyurursun." },
        ],
      },
      {
        after: 3,
        intro: [{ text: "Stok ayrıldı, sonra ödeme reddedildi. Ayrılan stoğa ne olur?", mood: "idea" }],
        answers: [
          { text: "İşlemi geri alırım", reply: "Hangisini? Dört tane vardı, dört ayrı veritabanında." },
          { text: "Ne olur ne olmaz, ayrılmış kalır", reply: "Kimsenin alamadığı mallarla dolu bir depon olur." },
          { text: "İkinci bir adım onu geri verir", reply: "Güzel. Saga, yapılanı ters adımlarla geri alır.", good: true },
        ],
      },
    ],
    won: { text: "Her siparişin bir sonu var, dört serviste de aynısı. Bu, sandığından daha az görülür.", mood: "happy" },
    lost: { text: "Bir yerde ödenmiş ama yola çıkmamış bir sipariş var. Ya da iki kez çıkmış. Adımları sırayla izle: hangi parça yetişemedi, hangisi hiç yoktu?", mood: "worried" },
  },
});
