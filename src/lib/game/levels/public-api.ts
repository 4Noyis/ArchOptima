import { mAll } from "@/i18n/core";
import { data } from "./data/public-api";
import type { LevelDef } from "./types";

/** Açık API. Belge: docs/arena/levels/06-public-api.md · İngilizcesi: src/i18n/en/levels/public-api.json */
export const level: LevelDef | null = mAll<LevelDef>({
  id: "public-api",
  data,
  title: "Açık API",
  blurb: "Bir müşterinin bozuk betiği, geri kalan herkesi düşürmesin.",
  focus: "İstemci başına sınır ve ortak sayaçlar",
  waves: ["İş ortakları katılıyor", "Çıkışı olmayan döngü", "Bir ortak büyük pakete geçiyor", "Redis yeniden başlıyor", "Herkes aynı anda yeniden deniyor"],
  // Sayaçları soran ağ geçididir: Redis yalnız sunuculara bağlıysa kimse sayaca bakmaz.
  wires: [["kong", "redis"]],
  worksWith: { redis: ["kong"], etcd: ["kong"] },

  dial: {
    on: "kong",
    title: "Sayaç deposu kapanınca",
    initial: "closed",
    options: [
      { id: "closed", label: "Kapalı kal (fail closed)", effect: "Sayamadığı isteği geri çevirir. Depo kapanırsa kimse içeri giremez." },
      { id: "open", label: "Açık kal (fail open)", effect: "Sayamadığı isteği geçirir. Depo kapalıyken sunucularda boş yer gerekir." },
      { id: "local", label: "Yerel sayaçlar", effect: "Ortak depoya hiç bakmaz, her geçit kendi sayar. İstek selinin yarısı her dalgada içeri girer." },
    ],
  },

  rules: [
    { damage: "wrong", hint: "Bir ortağın sınırı dalga sürerken yükselecek: kuralları canlı veren, Kong'a bağlı bir etcd gerekir.", why: "Ortak büyük paketin parasını ödedi, ama kural bir dosyada duruyordu. Eski sınırdan 429 almaya devam etti." },
    { damage: "down", hint: "Sayaç deposu kapanacak ve Kong “kapalı kal” ayarında: herkesi geri çevirir. Kong'un ayarını değiştir.", why: "Sayaç deposu kapandı, ağ geçidi de bütün istekleri geri çevirdi. Kesinti, korumanın kendisi oldu." },
  ],

  cards: [
    {
      id: "dark", category: "Ağ", icon: "◐", needs: ["kong"],
      title: "Sessiz deneme",
      benefit: "Sınırlayıcı önce kimseyi geri çevirmeden izledi: doğru sınır artık belli. İstek selinin %10'u değil, %5'i içeri girer.",
      tradeoff: "Sayaçlar ortak değilse ya da 4. dalgadaki gibi kaybolduysa etkisi yok.",
      prerequisite: "Tahtada Kong",
    },
    {
      id: "retry", category: "Ağ", icon: "↺", needs: ["kong"],
      title: "Retry-After başlığı",
      benefit: "Geri çevrilen istemci ne zaman döneceğini bilir: yeniden deneme fırtınası yarı yarıya zayıflar.",
      tradeoff: "Yalnız 5. dalgadaki fırtınaya yarar.",
      prerequisite: "Tahtada Kong",
    },
  ],

  stars: { spent: 270, third: { text: "5. dalgadaki fırtınayı 200 ms'nin altında geç", ok: ({ history }) => (history[data.waves.length - 1]?.latencyMs ?? Infinity) < 200 } },

  story: {
    intro: [
      { text: "Soru: açık API'ne uslu istemcilerden saniyede 62 istek geliyor. Bozuk bir betik bunun iki katını gönderiyor." },
      { text: "Bütçen $155. 5 dalga gelecek, sınır 420 ms." },
      { text: "Uslu olanları nasıl memnun edersin?", mood: "idea" },
    ],
    answers: [
      { text: "Bütün betikleri engellerim", reply: "Bir API'nin müşterileri zaten betiktir." },
      { text: "Kapıda her istemciye ayrı sınır koyarım", reply: "Doğru. Döngü kendi sınırına çarpar, ötekiler geçer.", good: true },
      { text: "Sığana kadar sunucu eklerim", reply: "Betiğin çıkışı yok. Ne alırsan doldurur." },
    ],
    checkpoints: [
      {
        after: 1,
        intro: [{ text: "Üç ağ geçidin var, sınır dakikada 100 istek. Sayaç nerede dursun?", mood: "idea" }],
        answers: [
          { text: "Her ağ geçidinin içinde", reply: "O zaman gerçek sınır 300 olur. İstemciler bunu çabuk fark eder." },
          { text: "Ortak ve hızlı bir depoda", reply: "Evet. Bütün geçitler aynı sayaca bakar.", good: true },
          { text: "PostgreSQL tablosunda", reply: "Sayı doğru çıkar, ama her isteğe bir yazma ekledin." },
        ],
      },
      {
        after: 3,
        intro: [{ text: "Sayaçları tutan Redis yeniden başlayacak. Ağ geçidi ne yapsın?", mood: "idea" }],
        answers: [
          { text: "İstekleri bir süre saymadan geçirsin", reply: "Güzel. Kısa bir süre sınırsız kalmak, kısa bir süre müşterisiz kalmaktan iyidir.", good: true },
          { text: "Redis'i beklesin", reply: "Her istek askıda kalır. Bu da geri çevirmektir, yalnız daha yavaşı." },
          { text: "Redis dönene kadar hepsini geri çevirsin", reply: "O zaman kesinti, korumanın kendisi olur." },
        ],
      },
    ],
    won: { text: "Döngü bir yerlerde hâlâ çalışıyor. Her seferinde geri çevriliyor. Hâlinden memnun gibi.", mood: "happy" },
    lost: { text: "Bedelini uslu istemciler ödedi. Kim içeri girdi, kim geri çevrildi, bir bak.", mood: "worried" },
  },
});
