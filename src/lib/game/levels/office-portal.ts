import { mAll } from "@/i18n/core";
import { data } from "./data/office-portal";
import type { LevelDef, RunFacts } from "./types";

/** Son dalgada (birincil çökerken) veritabanının yükü; o dalga oynanmadıysa sonsuz. */
const lastDbLoad = ({ history }: RunFacts) =>
  Math.max(...Object.entries(history[data.waves.length - 1]?.loads ?? { "postgres-": { util: Infinity } }).map(([id, load]) => (/^(postgres|standby)-/.test(id) ? load.util : 0)));

/** Şirket Portalı. Belge: docs/arena/levels/04-office-portal.md · İngilizcesi: src/i18n/en/levels/office-portal.json */
export const level: LevelDef | null = mAll<LevelDef>({
  id: "office-portal",
  data,
  title: "Şirket Portalı",
  blurb: "Bu hafta bir şeyler bozulacak. Ofiste kimse fark etmesin.",
  focus: "Tek arıza noktalarını ortadan kaldırmak",
  waves: ["Pazartesi girişleri", "Birinin ayağı kabloya takıldı", "1 numaralı sunucuda “küçük düzeltme”", "Sistem odası tatbikatı", "Maaş günü, bozuk disk"],
  // Yardımcılar yalnız yönettikleri parçaya bağlıyken iş görür; başka yere bağlanan keepalived bölümü kurtarmaz.
  worksWith: { keepalived: ["haproxy"], ansible: ["node", "java"], standby: ["postgres"] },

  rules: [
    { damage: "lost", hint: "Oturumlar sunucuların belleğinde duruyor: bütün sunucuların bağlı olduğu bir Redis gerekir. Yoksa çöken sunucu oturumları da götürür.", why: "Sunucu çökünce belleğindeki oturumlar da gitti. O sunucudaki herkes yeniden giriş yaptı." },
    { damage: "down", hint: "Yük dengeleyici çökecek: sunuculara bağlı ikinci bir HAProxy ve HAProxy'ye bağlı bir keepalived gerekir.", why: "Girişteki kutu çöktü ve adresini devralan olmadı. Sunucular sağlamdı, onlara giden yol yoktu." },
    { damage: "lost", hint: "Birincil veritabanı çökecek: PostgreSQL'e bağlı bir yedek veritabanı gerekir.", why: "Birincil veritabanı çöktü ve yerine geçecek bir yedek yoktu. Yazmaların gidecek yeri kalmadı." },
  ],

  cards: [
    {
      id: "drill", category: "Ağ", icon: "⚑",
      title: "Yangın tatbikatı",
      benefit: "Bir parça çöktüğünde sağlam olana geçiş 30 ms bekletmez.",
      tradeoff: "Kapasite eklemez. Çöken parçanın yine de bir yedeği olmalı.",
      prerequisite: "Yok",
    },
    {
      id: "spare", category: "Kapasite", icon: "▤", grant: { server: true },
      title: "Yedek parça",
      benefit: "Satın alınan en güçlü sunucunun aynısı depodan ücretsiz çıkar. Hiç yoksa Node.js çıkar. Temiz kurulmuştur: elle yapılan ayar onu yavaşlatmaz.",
      tradeoff: "Bağlanmazsa boşta kalır. Satılırsa para getirmez.",
      prerequisite: "Tahtada boş hücre",
    },
  ],

  stars: { spent: 270, third: { text: "5. dalgayı veritabanı yükü %60'ın altındayken geç", ok: (f) => lastDbLoad(f) < 0.6 } },

  story: {
    intro: [
      { text: "Soru: maaş günü İK portalına saniyede 58 istek geliyor. Neredeyse her gün bir şey bozulacak." },
      { text: "Bütçen $150. 5 dalga gelecek, sınır 450 ms." },
      { text: "Üç sağlam sunucun ve bir yük dengeleyicin var diyelim. En zayıf yerin neresi?", mood: "idea" },
    ],
    answers: [
      { text: "Kullanıcıların kendisi", reply: "İçimden katılıyorum. Ama önce girişteki o tek kutu çöker." },
      { text: "Sunucuların kendisi", reply: "Üç tane var. Birini kaybetmek kötü bir sabahtır, kötü bir hafta değil." },
      { text: "Girişteki yük dengeleyici", reply: "Evet. Üç sunucu da tek bir kutunun arkasında duruyor.", good: true },
    ],
    checkpoints: [
      {
        after: 1,
        intro: [{ text: "Yarın bir sunucu çökecek. Kimsenin oturumu kapanmasın. Oturumlar nerede dursun?", mood: "idea" }],
        answers: [
          { text: "Her sunucunun kendi belleğinde", reply: "O zaman o sunucudaki herkes 9.05'te yeniden giriş yapar." },
          { text: "Her kullanıcı hep aynı sunucuya gitsin", reply: "O sunucu çökünce oturumları da onunla gider." },
          { text: "Redis'te, bütün sunucular ortak kullansın", reply: "Güzel. Hangi sunucuya düşerse düşsün, kullanıcı tanınır.", good: true },
        ],
      },
      {
        after: 4,
        intro: [{ text: "Veritabanının diski bozulacak. Yazmaları hangisi kurtarır?", mood: "idea" }],
        answers: [
          { text: "Birincili izleyen bir yedek", reply: "Doğru. Birincil çökünce onun yerine geçer.", good: true },
          { text: "Daha büyük bir birincil", reply: "Tek arıza noktasını büyütürsen, büyük bir tek arıza noktan olur." },
          { text: "Bir okuma replikası", reply: "Bu kurulumda yalnız okumaları yanıtlar. Onu birincil yapan yok." },
        ],
      },
    ],
    won: { text: "Denetçiler fişleri çekti, tek bir telefon gelmedi. Biraz hayal kırıklığına uğramış gibiler.", mood: "happy" },
    lost: { text: "Portal dayanamadı. Her kutu için sor: bu çökerse ya da yavaşlarsa ne olur?", mood: "worried" },
  },
});
