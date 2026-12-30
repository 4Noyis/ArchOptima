import { mAll } from "@/i18n/core";
import { data } from "./data/weather-api";
import type { LevelDef } from "./types";

/** Hava Durumu API'si. Belge: docs/arena/levels/02-weather-api.md · İngilizcesi: src/i18n/en/levels/weather-api.json */
export const level: LevelDef | null = mAll<LevelDef>({
  id: "weather-api",
  data,
  title: "Hava Durumu API'si",
  blurb: "Herkes aynı soruyu soruyor. Cevabı, soru sunucuna varmadan ver.",
  focus: "Kenar önbelleği ve saklama süresi (TTL)",
  waves: ["Sabah işe gidiş", "Model güncellemesi", "Fırtına uyarısı", "Kazıyıcı uygulamalar", "Kasırga takibi##dalga"],

  dial: {
    on: "cdn",
    title: "CDN'de saklama süresi",
    initial: "10s",
    options: [
      { id: "10s", label: "10 saniye", effect: "Hep taze. Ama CDN, saklanabilen okumaların yalnız %40'ını yanıtlar." },
      { id: "60s", label: "60 saniye", effect: "CDN, saklanabilen okumaların %90'ını yanıtlar. Bilgi en çok bir güncelleme eski kalır." },
      { id: "1h", label: "1 saat", effect: "CDN, saklanabilen okumaların hepsini yanıtlar. Ama yeni bir uyarı bir saat geç görünür." },
    ],
  },

  rules: [
    { damage: "late", hint: "CDN cevabı bir saat saklıyor: fırtına uyarısı geç kalır.", why: "CDN bir saat boyunca eski tahmini gösterdi. Fırtına uyarısı, fırtınadan sonra ulaştı." },
    { damage: "late", hint: "CDN cevabı bir saat saklıyor: fırtına yön değiştirirse kimse görmez.", why: "Fırtına yön değiştirdi, CDN bir saat eski yolu gösterdi. Herkes şemsiyesini yanlış şehirde açtı." },
    { damage: "late", hint: "CDN cevabı bir saat saklıyor: kasırga haritada bir saat geride kalır.", why: "CDN kasırgayı bir saat önceki yerinde gösterdi. Buna takip değil, hatıra denir." },
  ],

  cards: [
    {
      id: "stale", category: "Önbellek", icon: "↻", needs: ["cdn"],
      title: "Yenilerken eskisini göster",
      benefit: "CDN'in kaçırdığı okumalar da soğuk önbelleğin etkisi de yarıya iner.",
      tradeoff: "Bazı kullanıcılar bir önceki tahmini görür.",
      prerequisite: "Tahtada CDN",
    },
  ],

  stars: { spent: 130, third: { text: "Tek uygulama sunucusuyla bitir", ok: (f) => f.n("node") + f.n("go") === 1 } },

  story: {
    intro: [
      { text: "Soru: fırtına günü hava durumu servisine saniyede 103 istek geliyor. Neredeyse hepsi okuma." },
      { text: "Bütçen $110. 5 dalga gelecek, sınır 400 ms." },
      { text: "Binlerce kişi aynı şehri soruyor. Cevap nereden gelsin?", mood: "idea" },
    ],
    answers: [
      { text: "Dört sunucudan", reply: "Dördü de canla başla çalışır. Aynı cümleyi tekrar tekrar söylemek için." },
      { text: "Kullanıcıya yakın bir yerden, kenardan", reply: "Doğru. CDN okumaların çoğunu kapıda yanıtlar.", good: true },
      { text: "Veritabanından, her seferinde", reply: "Aynı cevabı bin kez hesaplarsın." },
    ],
    checkpoints: [
      {
        after: 2,
        intro: [{ text: "Tahmin 60 saniyede bir değişiyor. Saklama süresini kaç yaparsın?", mood: "idea" }],
        answers: [
          { text: "Bir dakika kadar", reply: "Güzel. Bilgi en çok bir güncelleme eski kalır, sunucuna da çok az istek iner.", good: true },
          { text: "Bir saat", reply: "O zaman fırtına uyarısı, fırtına geçtikten sonra gelir." },
          { text: "Hiç saklamam, garanti olsun", reply: "Veri sağlam, sunucu baygın. 3. dalgada saniyede 58 istek var." },
        ],
      },
    ],
    won: { text: "Kasırga geçti, servis ayakta. Ben hâlâ yanıma şemsiye almıyorum.", mood: "happy" },
    lost: { text: "Servis fırtınaya yakalandı. Sunucun aynı cevabı tekrar tekrar mı hazırladı, yoksa saklanan cevap mı eskidi? Çaresi ona göre.", mood: "worried" },
  },

  debrief: {
    intro: [{ text: "Hangisi herkesin paylaştığı bir kenar önbelleğinde SAKLANMAZ?", mood: "idea" }],
    answers: [
      { text: "Şehir listesi", reply: "Neredeyse hiç değişmez. Sakla gitsin." },
      { text: "İzmir'in hava tahmini", reply: "Saklamak için bundan iyisi yok: gizli değil ve herkese aynı." },
      { text: "Bir kullanıcının kayıtlı ev adresi", reply: "Doğru. Kişiye özel cevabın ortak önbellekte işi yok.", good: true },
    ],
  },
});
