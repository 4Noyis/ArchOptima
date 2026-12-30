import { mAll } from "@/i18n/core";
import type { WaveResult } from "../simulation";
import { data } from "./data/notification";
import type { LevelDef } from "./types";

/** Dalga 10 saniye sürer, kuyruk 10 saniye daha boşalır: işçiler %75 doluysa son push bildirimi 5 saniye bekler. */
const pushInTime = ({ loads }: WaveResult) => Object.entries(loads).every(([id, { util }]) => !id.startsWith("worker-push-") || util <= 0.75);

/** Bildirim Merkezi. Belge: docs/arena/levels/07-notification.md · İngilizcesi: src/i18n/en/levels/notification.json */
export const level: LevelDef | null = mAll<LevelDef>({
  id: "notification",
  data,
  title: "Bildirim Merkezi",
  blurb: "Hemen “aldım” de, sonra gönder. Ama aynı bildirimi asla iki kez gönderme.",
  focus: "İş kuyruğu, işçiler ve iki kez yapılmayan iş",
  waves: ["Sipariş haberleri", "E-posta sağlayıcısının kötü günü", "Bozuk şablon", "Gönderim ortasında yeni sürüm", "Büyük bülten##dalga"],

  rules: [
    { damage: "lost", hint: "Bildirimleri gönderecek kimse yok: RabbitMQ'ya bağlı bir push işçisi ve bir e-posta işçisi gerekir.", why: "Kuyruktan iş alan push ya da e-posta işçisi eksikti: bildirimlerin bir kısmı hiç gönderilmedi." },
    { damage: "late", hint: "Tek kuyrukta yavaş e-postalar push bildirimlerini bekletir: her kanala, kendi işçisine bağlı ayrı bir RabbitMQ gerekir.", why: "Yavaş e-postalar tek kuyruğun önünü tıkadı, push bildirimleri arkalarında bekledi." },
    { damage: "down", hint: "Bozuk mesajı kenara alacak yer yok: RabbitMQ'ya bağlı bir ölü mektup kuyruğu gerekir.", why: "Bozuk mesaj, onu alan her işçiyi çökertti. Kenara alan olmadığı için de hep geri döndü." },
    { damage: "duplicate", hint: "Biten işleri hatırlayan parça yok: çöken işçinin işi ikinci kez yapılır. İşçilere bağlı bir idempotency deposu gerekir.", why: "İşçi, bildirimi gönderdi ama haber veremeden çöktü. Kuyruk işi yeniden verdi, aynı bildirim iki kez gitti." },
  ],

  // İşçiler işini, ölü mektup kuyruğu hatalı mesajı RabbitMQ'dan alır; idempotency deposuna işçiler sorar.
  worksWith: { "worker-push": ["rabbitmq"], "worker-mail": ["rabbitmq"], dlq: ["rabbitmq"], "idem-store": ["worker-push", "worker-mail"] },
  // İşçisi olmayan kuyruk iş görmez: ikinci kuyruk yalnız sayıyı doldurmak için konamaz.
  feeds: { rabbitmq: ["worker-push", "worker-mail"] },

  cards: [
    {
      id: "priority", category: "Kapasite", icon: "⇈", needs: ["worker-mail"],
      title: "Öncelik şeridi",
      benefit: "Şifre sıfırlama postaları bülteni sollar: büyük bülten dalga bitince gönderilir, e-posta işçilerine fazladan iş düşmez.",
      tradeoff: "Bülten okurlara geç ulaşır.",
      prerequisite: "Tahtada e-posta işçisi",
    },
    {
      id: "prefetch", category: "Kapasite", icon: "①", needs: ["worker-mail"],
      title: "Prefetch = 1",
      benefit: "Her işçi tek seferde tek iş alır; yavaş işler dolu bir işçide birikmez. E-posta işçilerinin yükü %20 azalır.",
      tradeoff: "Push işçilerine etkisi yok; onların işleri zaten kısa sürer.",
      prerequisite: "Tahtada e-posta işçisi",
    },
  ],

  stars: { spent: 350, third: { text: "Hiçbir push bildirimi 5 saniyeden çok beklemesin (push işçileri en çok %75 dolu)", ok: (f) => f.history.every(pushInTime) } },

  story: {
    intro: [
      { text: "Soru: bildirim servisine en yoğun anda saniyede 87 istek geliyor. Yarısından çoğu e-posta." },
      { text: "Bütçen $150. 5 dalga gelecek, sınır 400 ms." },
      { text: "E-posta sağlayıcısı her mesaj için iki saniye istiyor. API'n ne yapar?", mood: "idea" },
    ],
    answers: [
      { text: "Sağlayıcıyı bekler", reply: "Her istek iki saniye sürer. Sende yarım saniye bile yok." },
      { text: "E-postaları yalnız gece gönderir", reply: "Şifre sıfırlama postası da yarın gelir o zaman." },
      { text: "İşi kuyruğa koyar, hemen cevap verir", reply: "Güzel. Sağlayıcıyla işçi uğraşır, isteği yapan yoluna devam eder.", good: true },
    ],
    checkpoints: [
      {
        after: 2,
        intro: [{ text: "Bozuk bir mesaj, onu alan her işçiyi çökertiyor. Ne yaparsın?", mood: "idea" }],
        answers: [
          { text: "Kuyruğu boşaltırım", reply: "Sorun gider. Herkesin mesajı da onunla birlikte gider." },
          { text: "Olana kadar yeniden denerim", reply: "Hiç olmayacak. İşçileri sırayla devirmekten başka işe yaramaz." },
          { text: "Birkaç denemeden sonra kenara alırım", reply: "Evet. Ölü mektup kuyruğu onu, bir insan bakana kadar saklar.", good: true },
        ],
      },
      {
        after: 3,
        intro: [{ text: "Bir işçi push bildirimini gönderdi, “bitti” diyemeden çöktü. Şimdi ne olur?", mood: "idea" }],
        answers: [
          { text: "Kuyruk işi yeniden verir", reply: "Doğru. Bu yüzden sıradaki işçi önce bakmalı: bu iş zaten yapılmış mı?", good: true },
          { text: "Hiçbir şey, iş bitti", reply: "Kuyruğun bundan haberi yok. Ona söyleyen olmadı." },
          { text: "Mesaj kaybolur", reply: "Tam tersi: geri gelir." },
        ],
      },
    ],
    won: { text: "Herkes bildirimini aldı, tam bir kez. Pazarlama, iki kez olur mu diye soruyor.", mood: "happy" },
    lost: { text: "Bildirimler ya yolda kaldı ya da iki kez gitti. Önce en dolu parçaya bak. Sonra say: her işin bir parçası, her parçanın doğru bağlantısı var mı?", mood: "worried" },
  },
});
