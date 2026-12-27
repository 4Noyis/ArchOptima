import { mAll } from "@/i18n/core";
import type { WaveResult } from "../simulation";
import { data } from "./data/file-sync";
import type { LevelDef } from "./types";

/** Kuyruk bu dalgada çalışıyor muydu? Bağlanmamış parça yük almaz, sayılmaz. */
const queued = ({ loads }: WaveResult) => Object.keys(loads).some((id) => id.startsWith("rabbitmq-"));

/** Dosya Eşitleme. Belge: docs/arena/levels/17-file-sync.md · İngilizcesi: src/i18n/en/levels/file-sync.json */
export const level: LevelDef | null = mAll<LevelDef>({
  id: "file-sync",
  data,
  title: "Dosya Eşitleme",
  blurb: "400 MB'lık dosyada bir kelime değişti. Lütfen 400 MB gönderme.",
  focus: "Dosyayı bloklara bölmek, cihazlara haber vermek, sürümleri korumak",
  waves: ["Pazartesi çizimleri", "400 MB'lık model", "Şantiyeden dönüş", "İki kişi, tek plan", "Teslim gecesi"],

  dial: {
    on: "block-server",
    title: "Dosya değişince ne gitsin",
    initial: "whole",
    options: [
      { id: "whole", label: "Dosyanın tamamı", effect: "En basiti. Ama her kayıt blok sunucusuna 6 iş verir, veritabanına 1 satır yazar." },
      { id: "changed", label: "Değişen bloklar (4 MB)", effect: "Her kayıt blok sunucusuna 2 iş verir, veritabanına 1 satır yazar." },
      { id: "small", label: "Değişen bloklar (64 KB)", effect: "Her kayıt blok sunucusuna 1 iş verir. Ama blok listesi uzar: veritabanına 8 satır yazar." },
    ],
  },

  rules: [
    { damage: "down", why: "Çizimler hiçbir yere kaydedilemedi.", hint: "Dosyalar için istemciye bağlı bir blok sunucusu ile onun arkasında MinIO gerekir." },
    { damage: "wrong", why: "Şantiyeden dönen bilgisayar neyin değiştiğini öğrenemedi, eski planla çalışmaya devam etti.", hint: "Kaçan değişiklikler için sunuculara bağlı bir RabbitMQ ile onun arkasında bir değişiklik bildirici gerekir." },
    { damage: "lost", why: "İki kişi aynı planı aynı anda kaydetti. Kayıtların biri, ötekinin değişikliğini sildi.", hint: "Sürüm ile blok listesi birlikte yazılmalı: işlem (transaction) destekleyen bir veritabanı gerekir, örneğin PostgreSQL." },
  ],

  // Bloklar sunuculara uğramaz: istemciden doğrudan blok sunucusuna, oradan depoya gider. Kuyruk gelene kadar bildiriciye sunucular haber verir.
  wires: [["client", "block-server"]],
  worksWith: { "block-server": ["client"], minio: ["block-server"], rabbitmq: ["node", "go"], "sync-notifier": ["node", "go", "rabbitmq"] },
  feeds: { "block-server": ["minio"], rabbitmq: ["sync-notifier"] },

  cards: [
    {
      id: "dedupe", category: "Kapasite", icon: "⧉", needs: ["block-server"],
      title: "Aynı bloğu bir kez sakla",
      benefit: "Başkasında da olan blok yeniden yazılmaz: blok sunucusunun ve deponun yükü %25 azalır.",
      tradeoff: "Bir blok ancak onu kullanan son dosya da silinince silinir.",
      prerequisite: "Tahtada blok sunucusu",
    },
    {
      id: "coldStore", category: "Ekonomi", icon: "❄", needs: ["minio"], grant: { budget: 20 },
      title: "Eski sürümler ucuz depoda",
      benefit: "Hemen +$20 bütçe. Yükü ve gecikmeyi değiştirmez.",
      tradeoff: "Geçen yılın sürümünü açmak birkaç saat sürer.",
      prerequisite: "Tahtada MinIO",
    },
  ],

  stars: { spent: 330, third: { text: "Kaçan haftayı kuyruk saklasın: RabbitMQ, bilgisayar şantiyeden dönmeden (2. dalgadan beri) çalışsın", ok: (f) => f.history.slice(1).every(queued) } },

  story: {
    intro: [
      { text: "Teslim gecesi saniyede 70 istek geliyor. Neredeyse üçte biri çizim kaydediyor." },
      { text: "Bütçen $180. 5 dalga gelecek, sınır 340 ms." },
      { text: "Birisi 400 MB'lık dosyada tek bir kapıyı oynattı. Ne gönderirsin?", mood: "idea" },
    ],
    answers: [
      { text: "Dosyanın tamamını", reply: "Kapı yarın gelir, evin geri kalanıyla birlikte." },
      { text: "Yalnız değişen blokları", reply: "Evet. Birkaç megabayt gider, gerisi zaten orada.", good: true },
      { text: "Kapının fotoğrafını", reply: "Yaratıcı. Usta da evi fotoğrafa bakarak yapar." },
    ],
    checkpoints: [
      {
        after: 2,
        intro: [{ text: "Bir bilgisayar bir hafta çevrimdışı kaldı. Kaçırdıklarını nasıl öğrenir?", mood: "idea" }],
        answers: [
          { text: "Değişiklikleri onun için bir kuyruk sakladı", reply: "Doğru. Kaçırdıklarını sırayla okur.", good: true },
          { text: "Kendi eski halini yükler", reply: "Böylece o hafta herkes için silinir." },
          { text: "Her şeyi baştan indirir", reply: "O zaman gelecek hafta yetişir." },
        ],
      },
      {
        after: 3,
        intro: [{ text: "İki kişi aynı planı aynı anda düzenliyor. İkinci kaydı ne yaparsın?", mood: "idea" }],
        answers: [
          { text: "Son kaydeden kazanır", reply: "Birincisi de bunu şantiyede öğrenir." },
          { text: "Bir saat kimseye kayıt yaptırmam", reply: "Teslimden bir saat önce. Cesursun." },
          { text: "İkisini de saklar, çakışmayı gösteririm", reply: "Güzel. Tek yanlış cevap, emeği sessizce kaybetmek.", good: true },
        ],
      },
    ],
    won: { text: "Bütün planlar eşit. “son_son_v7” adlı dosya bile.", mood: "happy" },
    lost: { text: "Birisi hâlâ çizim bekliyor. Nedenini oku: sorun bilgi yolunda mı, blok yolunda mı?", mood: "worried" },
  },
});
