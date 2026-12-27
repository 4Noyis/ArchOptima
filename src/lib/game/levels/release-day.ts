import { mAll } from "@/i18n/core";
import type { WaveResult } from "../simulation";
import { data } from "./data/release-day";
import type { LevelDef } from "./types";

/** Yeni sürüm o dalgada kontrol grubuyla karşılaştırıldı mı? Bağlı olmayan parça yüklerde görünmez. */
const compared = (h: WaveResult) => Object.keys(h.loads).some((part) => part.startsWith("canary-analysis-"));

/** Sürüm Günü. Belge: docs/arena/levels/20-release-day.md · İngilizcesi: src/i18n/en/levels/release-day.json */
export const level: LevelDef | null = mAll<LevelDef>({
  id: "release-day",
  data,
  title: "Sürüm Günü",
  blurb: "Sistem çalışıyor. Şimdi onu, insanlar kullanırken beş kez değiştir.",
  focus: "Canary ile adım adım yayın, eski sürümle karşılaştırma ve geri dönüş",
  waves: ["1. sürüm: yeni ödeme sayfası", "2. sürüm: yeni altyapı", "3. sürüm: ad sütunu ikiye bölünüyor", "4. sürüm: resim önizleme", "5. sürüm: zararsız, ama gürültülü bir pazartesi"],

  dial: {
    on: "rollouts",
    title: "Canary'nin ilk adımı",
    initial: "50",
    options: [
      { id: "1", label: "Kullanıcıların %1'i, 1 dakika", effect: "Sürüm bozuksa bunu neredeyse kimse görmez. Ama bir dakikada gelen birkaç istek yavaş bir sızıntıyı göstermez." },
      { id: "5", label: "Kullanıcıların %5'i, 10 dakika", effect: "Karşılaştırmaya yetecek kadar istek gelir. Sürüm bozuksa kullanıcıların %95'i bunu görmez." },
      { id: "50", label: "Kullanıcıların %50'si, 1 dakika", effect: "Yanıt çabuk gelir. Ama sürüm bozuksa kullanıcıların yarısı bunu görür, bir dakika da sızıntıya yetmez." },
    ],
  },

  rules: [
    { damage: "down", hint: "Yeni sürüm herkese birden gitmemeli: HAProxy'ye bağlı bir Argo Rollouts gerek.", why: "Yeni ödeme sayfası herkese birden açıldı. Beş kişiden biri hata gördü, dönecek yol da yoktu." },
    { damage: "down", hint: "Canary'nin ilk adımı %50: sürüm bozuksa kullanıcıların yarısı bunu görür. Argo Rollouts'taki ayarı küçült.", why: "Yeni sürüm, onu kullananların beşte birine hata veriyordu ve kullanıcıların yarısındaydı. On kişiden biri ödeyemedi." },
    { damage: "down", hint: "Yeni sunucular daha açılırken istek alacak: sunuculara bağlı bir hazırlık denetimi gerek.", why: "Yeni sunucular açılmadan istek aldı. Üç saniye boyunca onlara düşen herkes boş sayfaya baktı." },
    { damage: "wrong", hint: "Eski ve yeni sürüm başka sütunlar arıyor: geçişi sonradan açan, sunuculara bağlı özellik bayrakları gerek.", why: "Yeni sürüm yeni sütunlara geçti, eski sürüm hâlâ eskisine yazıyordu. Müşterilerin yarısının adı eksik." },
    { damage: "down", hint: "Sızıntı yavaş büyür, bakmayan görmez: Argo Rollouts'a bağlı bir Canary analizi gerek.", why: "Yeni sürüm ilk dakikalarda sağlıklıydı. Belleği yavaş yavaş doldu, karşılaştıran olmadı, herkes ona geçti." },
    { damage: "down", hint: "Sızıntı bir dakikada belli olmaz: canary'nin ilk adımı 10 dakika sürmeli. Ayarı Argo Rollouts'ta değiştir.", why: "Canary bir dakika sürdü ve o dakikada her şey normaldi. Sızıntı, herkes yeni sürüme geçince belli oldu." },
    { damage: "wrong", hint: "Pazartesi hatalar her yerde artar: suçu sürüme atmadan önce Argo Rollouts'a bağlı bir Canary analizi gerek.", why: "Hatalar arttı, suç yeni sürüme kaldı ve sağlam sürüm geri alındı. Eski sürüm de aynı hataları veriyordu." },
  ],

  // Analiz, kararını trafiği bölen parçaya söyler. İki denetim parçası yalnız böyle bağlanır.
  wires: [["canary-analysis", "rollouts"]],
  worksWith: {
    rollouts: ["haproxy"],
    "green-env": ["haproxy"],
    "canary-analysis": ["rollouts"],
    readiness: ["node", "go", "java"],
    "feature-flags": ["node", "go", "java"],
  },

  cards: [
    {
      id: "small-releases", category: "Ekonomi", icon: "½", grant: { budget: 20 },
      title: "Küçük sürümler",
      benefit: "Her sürümde yarısı kadar değişiklik var, hatayı aramak kısa sürer: bütçene $20 kalır.",
      tradeoff: "Yükü ve gecikmeyi değiştirmez, denetim parçalarının yerini tutmaz.",
      prerequisite: "Gerekmez",
    },
    {
      id: "error-budget", category: "Ekonomi", icon: "✓", needs: ["rollouts"], grant: { budget: 20 },
      title: "Hata bütçesi",
      benefit: "Günde bir canary'nin başarısız olması olağan sayılır, kimse gece nöbetine çağrılmaz: bütçene $20 kalır.",
      tradeoff: "Yükü ve gecikmeyi değiştirmez. Bozuk sürüm yine geri alınmalı.",
      prerequisite: "Tahtada Argo Rollouts",
    },
  ],

  stars: { spent: 130, third: { text: "Beş sürümün beşi de eskisiyle karşılaştırılsın (Canary analizi ilk dalgadan beri çalışsın)", ok: (f) => f.history.every(compared) } },

  story: {
    intro: [
      { text: "Soru: sistem sağlıklı, saniyede 83 istek taşıyor. Bugün beş yeni sürüm çıkacak." },
      { text: "Bütçen $65. 5 dalga gelecek, sınır 420 ms. Sürümlerin en az ikisi bozuk." },
      { text: "İlk sürümü nasıl yayınlarsın?", mood: "idea" },
    ],
    answers: [
      { text: "Çalışan sisteme dokunmam", reply: "O zaman iyileşmez de." },
      { text: "Önce birkaç kullanıcıya veririm, sonra karşılaştırırım", reply: "Evet. Bozulacaksa küçük bozulsun.", good: true },
      { text: "Herkese birden, cuma öğleden sonra", reply: "Cesaretine hayranım. Paylaşmıyorum." },
    ],
    checkpoints: [
      {
        after: 1,
        intro: [{ text: "Canary'nin kötü olduğunu nereden anlarsın?", mood: "idea" }],
        answers: [
          { text: "Tam şu anda, eski sürümle karşılaştırırım", reply: "Doğru. Aynı an, aynı kalabalık, tek fark.", good: true },
          { text: "Geçen haftayla karşılaştırırım", reply: "Geçen hafta kullanıcılar başkaydı, hava başkaydı, indirim de yoktu." },
          { text: "Biri nasılsa arar", reply: "Arar. Ama seni değil." },
        ],
      },
      {
        after: 2,
        intro: [{ text: "Sıradaki sürüm ad sütununu ikiye bölüyor. Eski sürüm hâlâ çalışıyor. Önce ne yaparsın?", mood: "idea" }],
        answers: [
          { text: "Her şeyi bir saatliğine durdururum", reply: "Olur. Adına da kesinti denir." },
          { text: "Hemen bölerim", reply: "Eski sürümün aradığı sütun artık yok. Kullanıcıları da." },
          { text: "Yeni sütunları eklerim, iki sürüm de çalışır, eskisini en son silerim", reply: "Güzel. Üç sıkıcı adım, her an geri dönebilirsin.", good: true },
        ],
      },
    ],
    won: { text: "Beş sürüm, iki geri alma, sıfır manşet. Sürüm günü için en büyük övgü: sıkıcıydı.", mood: "happy" },
    lost: { text: "Sürüm günü kötü bitti. Sen fark etmeden önce kaç kişi gördü?", mood: "worried" },
  },
});
