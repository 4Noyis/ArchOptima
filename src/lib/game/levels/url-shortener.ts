import { mAll } from "@/i18n/core";
import { data } from "./data/url-shortener";
import type { LevelDef } from "./types";

/** URL Kısaltıcı. Belge: docs/arena/levels/05-url-shortener.md · İngilizcesi: src/i18n/en/levels/url-shortener.json */
export const level: LevelDef | null = mAll<LevelDef>({
  id: "url-shortener",
  data,
  title: "URL Kısaltıcı",
  blurb: "İki link aynı kodu almamalı. Bir sunucu çökse bile yönlendirme hızlı kalmalı.",
  focus: "Okuma ve yazma yolunu ayırmak, hazır anahtarlar",
  waves: ["İlk ziyaretçiler", "Link paylaşımı", "Sosyal medya dalgası", "Toplu link üretimi", "Viral zirve"],
  // Anahtarı link kaydeden sunucu ister; yük dengeleyiciye bağlanan servis kimseye anahtar vermez.
  // Linki de sunucu okur: veritabanına yalnız anahtar servisi bağlıysa yönlendirme yapılamaz.
  worksWith: { kgs: ["node", "go", "java"], mysql: ["node", "go", "java"], cassandra: ["node", "go", "java"] },

  rules: [],

  cards: [
    {
      id: "block", category: "Veri", icon: "#", needs: ["kgs"], grant: { budget: 20 },
      title: "Ayrılmış anahtarlar",
      benefit: "Sunucular 100 anahtarı bellekte tutar: yeni link, anahtar servisini beklemez. Servisin yükü yüzde bire iner. +$20 bütçe.",
      tradeoff: "Veritabanının yükü değişmez. Çöken sunucunun elindeki anahtarlar boşa gider.",
      prerequisite: "Tahtada anahtar üretim servisi",
    },
  ],

  stars: {
    spent: 280,
    third: {
      text: "Anahtar üretim servisini 2. dalgadan itibaren kullan",
      ok: ({ history }) => history.length === data.waves.length && history.slice(1).every((wave) => Object.keys(wave.loads).some((id) => id.startsWith("kgs-"))),
    },
  },

  story: {
    intro: [
      { text: "Soru: link servisi viral oldu, saniyede 113 istek geliyor. Yolda bir sunucu çökecek." },
      { text: "Bütçen $140. 5 dalga gelecek, sınır 500 ms." },
      { text: "Bir Node.js sunucu 30 istek taşır. Nasıl büyürsün?", mood: "idea" },
    ],
    answers: [
      { text: "Tek sunucu alırım, ama en büyüğünü", reply: "Java bile 65 taşır. O da çökünce elinde bir şey kalmaz." },
      { text: "Yük dengeleyicinin arkasına birkaç sunucu koyarım", reply: "Evet. Biri düşer, ötekiler devam eder. Yetmezse bir tane daha eklersin.", good: true },
      { text: "Veritabanını ikiye katlarım", reply: "İstekler veritabanına varmadan sunucuda takılır." },
    ],
    checkpoints: [
      {
        after: 3,
        intro: [{ text: "Pazarlama toplu link üretecek. İki linkin aynı kodu almasını nasıl önlersin?", mood: "idea" }],
        answers: [
          { text: "Havuzdan hazır bir anahtar alırım", reply: "Güzel. Anahtar üretim servisi kodu önceden ayırır, veritabanına “bu kod boşta mı” diye sorulmaz.", good: true },
          { text: "Linkleri tek bir sunucu üretir", reply: "İyi fikir. Ta ki çöken sunucu o olana kadar." },
          { text: "Rastgele bir kod seçip umut ederim", reply: "Umut bir veritabanı kısıtı değildir. En azından bir kontrol gerekir." },
        ],
      },
    ],
    won: { text: "Link viral oldu, sistem gözünü bile kırpmadı. Övgüyü pazarlama toplayacak.", mood: "happy" },
    lost: { text: "Servis bu dalgayı kaldıramadı. Dalganın konusu neydi, ona bir daha bak.", mood: "worried" },
  },

  debrief: {
    intro: [{ text: "Müşteri her tıklamayı saymak istiyor. Hangi yönlendirmeyi gönderirsin?", mood: "idea" }],
    answers: [
      { text: "301, kalıcı", reply: "Tarayıcı bunu hatırlar ve sana bir daha sormaz. Sayaç da durur." },
      { text: "Yönlendirmem, uzun adresi gösteririm", reply: "Çok dürüst bir link kısaltıcı olur. Kimse kullanmaz." },
      { text: "302, geçici", reply: "Doğru. Her tıklama sana geri gelir. Bedeli daha çok trafik.", good: true },
    ],
  },
});
