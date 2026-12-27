import { mAll } from "@/i18n/core";
import { data } from "./data/monolith-split";
import type { LevelDef } from "./types";

/** Monoliti Bölmek. Belge: docs/arena/levels/26-monolith-split.md · İngilizcesi: src/i18n/en/levels/monolith-split.json */
export const level: LevelDef | null = mAll<LevelDef>({
  id: "monolith-split",
  data,
  title: "Monoliti Bölmek",
  blurb: "Uçağın bütün parçalarını değiştireceksin. Uçak inmeyecek.",
  focus: "Strangler cephesi, veri eşitleme ve adım adım geçiş",
  waves: ["İlk gün", "Eski kod bir alanı değiştirdi", "Bir kitabın iki fiyatı", "Ön kapı sıkıştı", "Yılbaşı alışverişi", "Şalter iniyor"],

  dial: {
    on: "facade",
    title: "İlk ne taşınacak",
    initial: "checkout",
    options: [
      { id: "checkout", label: "Ödeme adımı", effect: "En çok parayı o getirir. Ama sistemin geri kalanına en çok bağlı olan da odur." },
      { id: "catalog", label: "Ürün kataloğu", effect: "Çoğu okumadır, bağlantısı azdır, eskisiyle kolay karşılaştırılır." },
      { id: "all", label: "Hepsi birden", effect: "Bu, her şeyi baştan yazmaktır: yeni servis hiçbir dalgada hazır olmaz." },
    ],
  },

  rules: [
    { damage: "late", hint: "Eski sistemin önünde, istekleri eskiye ya da yeniye gönderecek bir strangler cephesi gerek.", why: "Eski sistemin önünde cephe yoktu. Taşınma daha başlamadan bir dalga gecikti." },
    { damage: "wrong", hint: "Cepheye bağlı bir ayrılmış servis ve ona bağlı bir çeviri katmanı gerek.", why: "Eski kod bir alanın adını değiştirdi. Yeni servis ya da değişikliği ona çevirecek katman yoktu. Fiyatın yeri boş kaldı." },
    { damage: "down", hint: "İlk taşınan parça ödeme olacak: her şeye bağlı, onunla birlikte her şey durur.", why: "Önce ödeme taşındı. Eski kodun yarısı ona bağlıydı, o durunca mağaza da durdu." },
    { damage: "late", hint: "Hepsi birden taşınıyor: yeni servis bu dalgaya yetişmez.", why: "Her şey birden taşınacaktı. Yeni sistem iki haftaya hazır. Geçen ay da iki haftaya hazırdı." },
    { damage: "wrong", hint: "Ayrılmış servise bağlı yeni bir PostgreSQL ve onu MySQL ile eşit tutan bir veri eşitleme (CDC) gerek.", why: "Bir kitabın iki fiyatı vardı, farkı bulacak bir eşitleme yoktu. Müşteriler ucuz olanı seçti." },
    { damage: "down", hint: "Bir cephe çökecek: ikinci bir cephe ve adresi ona geçirecek, cephelere bağlı bir keepalived gerek.", why: "Cephe çöktü, adresini devralan olmadı. Eski sistem de yeni sistem de çalışıyordu, ama kimse onlara ulaşamadı." },
    { damage: "down", hint: "Eski sistem kapanıyor: bütün yük için en az iki ayrılmış servis ve onlara bağlı bir PostgreSQL gerek.", why: "Şalter indi, yeni taraf tek başına yetmedi. Biri eski sistemin fişini geri taktı." },
  ],

  // Ayrılmış servis geçiş boyunca iki veritabanını da kullanabilir: önce eskisini, sonra kendi veritabanını.
  wires: [["module-svc", "postgres"]],
  // İstekler istemciden cepheye, oradan sunuculara gider; yalnız bir yardımcının dokunduğu parça kimseye yanıt vermez.
  // Eşitleme eski veritabanından okur, yenisine yazar. Çeviri ayrılmış servis için, sanal adres cepheler için iş yapar.
  worksWith: {
    facade: ["client"], java: ["client", "facade"], "module-svc": ["client", "facade"], mysql: ["java", "module-svc"], postgres: ["module-svc"],
    acl: ["module-svc"], "cdc-sync": ["mysql"], keepalived: ["facade"],
  },
  feeds: { facade: ["java", "module-svc"], "cdc-sync": ["postgres"] },

  cards: [
    {
      id: "shadow", category: "Veri", icon: "◐", needs: ["module-svc"], grant: { budget: 20 },
      title: "Gölge okumalar",
      benefit: "Yeni servis sessizce yanıt verir, eskisiyle karşılaştırılır: fark müşteriden önce bulunur. +$20 bütçe.",
      tradeoff: "Farkı bulur ama düzeltmez; veri eşitleme yine gerekir. Dalgaların yükü aynı kalır.",
      prerequisite: "Tahtada ayrılmış servis",
    },
    {
      id: "two-teams", category: "Kapasite", icon: "⚌", grant: { part: "module-svc" },
      title: "İki ekip, iki iş listesi",
      benefit: "Ücretsiz bir ayrılmış servis tahtaya eklenir (45 istek/sn).",
      tradeoff: "Bağlanmazsa boşta kalır. Satılırsa para getirmez.",
      prerequisite: "Tahtada boş hücre",
    },
  ],

  stars: {
    spent: 245,
    third: { text: "Eski sistemi bir dalga erken, 5. dalgada kapat", ok: (f) => !!f.history[4] && !Object.keys(f.history[4].loads).some((part) => /^(java|mysql)-/.test(part)) },
  },

  story: {
    intro: [
      { text: "Soru: bu eski mağaza yoğun sezonda saniyede 78 istek alıyor. Tek bir Java sunucusu ile MySQL'i var, ikisi de tahtanda duruyor." },
      { text: "Bütçen $115. 6 dalga gelecek, sınır 460 ms. Son dalgada eski sistem kapanacak." },
      { text: "Durması yasak bir sistemi nasıl değiştirirsin?", mood: "idea" },
    ],
    answers: [
      { text: "Dokunmam, çalışıyor", reply: "Onu bilen son kişi emekli olana kadar çalışır." },
      { text: "Önüne bir cephe koyar, yolları tek tek taşırım", reply: "Evet. Her adım küçüktür ve her adımdan geri dönülebilir.", good: true },
      { text: "Yenisini yazar, bir pazar günü geçerim", reply: "İki yıla hazır olur. Bir pazar günü. Kâğıt üzerinde." },
    ],
    checkpoints: [
      {
        after: 1,
        intro: [{ text: "Önce hangi parçayı taşırsın?", mood: "idea" }],
        answers: [
          { text: "Ürün kataloğu", reply: "Güzel. Çoğu okuma, bağlantısı az, karşılaştırması kolay.", good: true },
          { text: "Ödeme, en önemlisi o", reply: "Her şeye bağlı olan da o. Bozulmayı kaldırabilecek bir şeyle başla." },
          { text: "Kimsenin anlamadığı parça", reply: "O en son gider. Çiçeklerle." },
        ],
      },
      {
        after: 2,
        intro: [{ text: "Birkaç ay iki veritabanı birlikte yaşayacak. Yenisinin doğru olduğunu nereden bilirsin?", mood: "idea" }],
        answers: [
          { text: "Müşterilere sorarım", reply: "Ödeme yaparken fark ederler, o da yalnız bir kez." },
          { text: "Eşitleme işi hata vermiyorsa doğrudur", reply: "Bir şey kopyalamış. Doğru şeyi mi?" },
          { text: "Her değişikliği kopyalar, iki tarafı hep karşılaştırırım", reply: "Doğru. Güven, haftalarca sıfır fark görünce başlar.", good: true },
        ],
      },
    ],
    won: { text: "Eski sistem kapandı. Biri onun için pasta yapmış. Ben de birkaç söz söyledim.", mood: "happy" },
    lost: { text: "Eski ile yeni birbirinin yoluna çıktı. Her istek için sor: yanıttan kim sorumlu?", mood: "worried" },
  },
});
