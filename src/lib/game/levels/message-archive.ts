import { mAll } from "@/i18n/core";
import { data } from "./data/message-archive";
import type { LevelDef } from "./types";

/** Mesaj Arşivi. Belge: docs/arena/levels/25-message-archive.md · İngilizcesi: src/i18n/en/levels/message-archive.json */
export const level: LevelDef | null = mAll<LevelDef>({
  id: "message-archive",
  data,
  title: "Mesaj Arşivi",
  blurb: "Trilyonlarca küçük satır, halka gibi dizilmiş makineler. Biri hep bozuk.",
  focus: "Veritabanı halkası, üç kopya ve çoğunluk (quorum)",
  waves: ["Yeni bir topluluk", "Büyük kanalda @everyone", "Bir düğüm karardı", "Mesajları silinmiş bir kanal", "Ağ ikiye bölündü"],

  dial: {
    on: "scylla",
    title: "Yanıtı beklenen kopya (toplam üç kopya var)",
    initial: "w3r1",
    options: [
      { id: "w1r1", label: "Yazarken 1, okurken 1", effect: "En hızlısı. Ama ağ bölününce okuma eski bir mesajı geri getirebilir." },
      { id: "w2r2", label: "Yazarken 2, okurken 2", effect: "Okuma en yeni değeri hep görür, bir düğüm eksik olabilir. Halkaya iki kat okuma gider." },
      { id: "w3r1", label: "Yazarken 3, okurken 1", effect: "Okumalar hızlı. Ama tek bir düğüm bozulursa bütün yazmalar durur." },
    ],
  },

  rules: [
    { damage: "lost", hint: "Üç kopya için birbirine ya da sunucuya bağlı en az üç ScyllaDB düğümü gerek.", why: "Üç kopya, üç ayrı düğüm ister. Olmayan düğümün kopyası hiç yazılmadı." },
    { damage: "down", hint: "Binlerce kişi aynı kanalı açacak: sunucularla halka arasında, aynı okumaları birleştiren bir veri servisi gerek.", why: "Aynı kanal bin kez soruldu, aynı üç düğüm bin kez yanıtladı. Sonra yanıt vermeyi bıraktılar." },
    { damage: "down", hint: "Bir düğüm kapalı, ama her yazma üç kopyayı da bekliyor.", why: "Yazmalar üç kopyayı da bekledi, biri kapalıydı. Dalga boyunca tek bir mesaj kaydedilmedi." },
    { damage: "wrong", hint: "Ağdan kopan düğüm yeni mesajları görmüyor. Tek kopyaya soran okuma ona denk gelebilir.", why: "Okumalar, ağdan kopan düğüme de sordu. Silinmiş mesajlar geri geldi, yeniler görünmedi." },
    { damage: "down", hint: "Bir düğüm ağdan koptu, ama her yazma üç kopyayı da bekliyor.", why: "Yazmalar, ağdan kopan düğümün yanıtını bekledi. Kimse mesaj gönderemedi." },
  ],

  // Veri servisi okumaları sunuculardan alıp birleştirir; yük dengeleyiciye bağlıyken önünden geçen okuma yoktur.
  worksWith: { "data-service": ["node", "go"] },
  feeds: { "data-service": ["scylla"] },

  cards: [
    {
      id: "handoff", category: "Veri", icon: "⇋", needs: ["scylla"], grant: { budget: 20 },
      title: "Komşuya emanet (hinted handoff)",
      benefit: "Komşu düğüm, kapalı düğümün yazmalarını saklar ve dönünce ona verir. +$20 bütçe.",
      tradeoff: "Yazma yine aynı sayıda kopyayı bekler. Dalgaların yükü aynı kalır.",
      prerequisite: "Tahtada ScyllaDB düğümü",
    },
    {
      id: "repair", category: "Veri", icon: "☾", needs: ["scylla"], grant: { budget: 20 },
      title: "Gece onarımı",
      benefit: "Kopyalar sakin saatlerde karşılaştırılır, eski kalan yenilenir. +$20 bütçe.",
      tradeoff: "Gün içinde ağdan kopan bir düğüme yetişemez. Dalgaların yükü aynı kalır.",
      prerequisite: "Tahtada ScyllaDB düğümü",
    },
  ],

  stars: { spent: 445, third: { text: "Halkadaki hiçbir düğüm %80'i aşmasın", ok: (f) => f.history.every((h) => Object.entries(h.loads).every(([part, l]) => !part.startsWith("scylla") || l.util <= 0.8)) } },

  story: {
    intro: [
      { text: "Soru: mesaj arşivine saniyede 72 istek geliyor, yarısı yeni mesaj." },
      { text: "Bütçen $190. 5 dalga gelecek, sınır 190 ms. Makinelerden biri bozulacak." },
      { text: "Mesajları makinelere nasıl dağıtırsın?", mood: "idea" },
    ],
    answers: [
      { text: "Mesaj numarasını makine sayısına böler, kalana bakarım", reply: "Bir makine eklersin, neredeyse bütün mesajlar yer değiştirir." },
      { text: "Tarihe göre, her yıla bir makine", reply: "Bu yılın makinesi çok çalışır. Ötekiler uyur." },
      { text: "Bir halkaya dizerim, her makine birkaç parçasına bakar", reply: "Evet. Yeni makine herkesten biraz alır, gerisi yerinde kalır.", good: true },
    ],
    checkpoints: [
      {
        after: 1,
        intro: [{ text: "Üç kopya var. Bir yazmanın geçerli olması için kaçı yanıt vermeli?", mood: "idea" }],
        answers: [
          { text: "Üçü de", reply: "O zaman tek bir bozuk makine her şeyi durdurur." },
          { text: "Biri yeter, hızlı olur", reply: "Tam da o makine yanarsa mesaj hiç yazılmamış olur." },
          { text: "İkisi; okurken de ikisine sorarım", reply: "Doğru. İki grupta da bulunan bir makine hep vardır.", good: true },
        ],
      },
      {
        after: 3,
        intro: [{ text: "Bir kanalın bütün mesajları tek bölümde duruyor. Kanal beş yaşında. Sorun var mı?", mood: "idea" }],
        answers: [
          { text: "Var, anahtara bir zaman dilimi eklerim", reply: "Güzel. Her bölüm birkaç gün sonra büyümeyi bırakır.", good: true },
          { text: "Yok, düzen iyidir", reply: "Çok düzenli bir 40 GB." },
          { text: "Var, eski mesajları silerim", reply: "Sildiklerin arasından önemli olanı mutlaka sorarlar." },
        ],
      },
    ],
    won: { text: "Bir düğüm yandı, biri ağdan koptu. Kimsenin “günaydın” mesajı kaybolmadı.", mood: "happy" },
    lost: { text: "Arşiv ya sustu ya da yanlış hatırladı. Bir mesajı sunucudan halkaya kadar izle, sonra beklediğin kopyaları say.", mood: "worried" },
  },
});
