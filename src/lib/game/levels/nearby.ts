import { mAll } from "@/i18n/core";
import type { WaveResult } from "../simulation";
import { data } from "./data/nearby";
import type { LevelDef } from "./types";

/** Konum indekslerinin hepsi en çok yarı yarıya dolu. */
const halfFree = (wave: WaveResult | undefined) => {
  const index = Object.entries(wave?.loads ?? {}).filter(([id]) => id.startsWith("geo-index-"));
  return index.length > 0 && index.every(([, { util }]) => util <= 0.5);
};

/** Yakındaki Araçlar. Belge: docs/arena/levels/12-nearby.md · İngilizcesi: src/i18n/en/levels/nearby.json */
export const level: LevelDef | null = mAll<LevelDef>({
  id: "nearby",
  data,
  title: "Yakındaki Araçlar",
  blurb: "Bütün araçlar hareket ederken en yakını nerede?",
  focus: "Konum indeksi, hücre boyu ve konum akışı",
  waves: ["Havaalanında sabah", "İş çıkışı", "Yağmur", "Cuma gecesi", "Konser bitti"],

  dial: {
    on: "geo-index",
    title: "Hücre boyu",
    initial: "building",
    options: [
      { id: "district", label: "Bir semt", effect: "Arama tek hücreye bakar. Ama cevaptaki araç sayısı 3 katına çıkar, her birinin bilgisi ayrıca okunur." },
      { id: "blocks", label: "Birkaç sokak", effect: "Yolcunun hücresi ile komşuları yeter: az okuma, yakın araçlar." },
      { id: "building", label: "Tek bina", effect: "Cevap çok kesin. Ama aynı alan için okunan hücre sayısı 4 katına çıkar." },
    ],
  },

  rules: [],

  // Konumlar arama sunucularına uğramaz: yük dengeleyiciden doğrudan akışa gider.
  wires: [["envoy", "kafka"], ["kafka", "geo-index"]],
  // İndeksi arama sunucuları okur; yalnız konum yazılan bir indeks kimseye araç bulmaz.
  worksWith: { "geo-index": ["node", "go"] },
  // Konumlar indekste durur: veritabanına yazan bir Kafka eski konumlardan müze kurar.
  feeds: { kafka: ["geo-index"] },

  cards: [
    {
      id: "split", category: "Veri", icon: "⬡", needs: ["geo-index"],
      title: "Kalabalık hücreyi böl",
      benefit: "Kalabalık hücre yedi küçük hücreye bölünür: son dalgada konum indeksi iki kat iş yapmaz.",
      tradeoff: "Öteki dalgalara etkisi yok.",
      prerequisite: "Tahtada konum indeksi",
    },
    {
      id: "moving", category: "Kapasite", icon: "➤",
      title: "Yalnız hareket ederken bildir",
      benefit: "Duran araçlar susar: konum güncellemeleri %30 azalır.",
      tradeoff: "Duran bir aracın bağlantısı koparsa bunu geç öğrenirsin.",
      prerequisite: "Yok",
    },
  ],

  stars: { spent: 290, third: { text: "Son dalgada konum indeksinin yarısı boş kalsın: ikinci bir konsere de yer olsun (en çok %50 dolu)", ok: (f) => halfFree(f.history[4]) } },

  story: {
    intro: [
      { text: "Soru: konser bitti, saniyede 88 istek geliyor. Üçte biri, yerini bildiren araçlardan." },
      { text: "Bütçen $160. 5 dalga gelecek, sınır 320 ms." },
      { text: "En yakın aracı nasıl bulursun?", mood: "idea" },
    ],
    answers: [
      { text: "En uzun süredir boş duran aracı yollarım", reply: "Sürücüye karşı adil. Ama kendisi nehrin öbür yakasında." },
      { text: "Yolcunun hücresine ve komşularına bakarım", reply: "Evet. Bütün şehir yerine birkaç kısa liste.", good: true },
      { text: "Her araca olan uzaklığı hesaplarım", reply: "Her yolcu için, her araç için. Yolcu yürür gider." },
    ],
    checkpoints: [
      {
        after: 1,
        intro: [{ text: "Bir araç dört saniyede bir yerini bildiriyor. Bu bilgi nereye gitsin?", mood: "idea" }],
        answers: [
          { text: "Ana veritabanına, sonsuza dek", reply: "Eski konumlardan bir müze kurarsın." },
          { text: "Bir akıştan geçip bellekteki indekse", reply: "Doğru. Yeni konum, eskisinin yerini alır.", good: true },
          { text: "Hiçbir yere, yolcu telefon etsin", reply: "Bunu yapan son taksi durağı da artık bir müze." },
        ],
      },
      {
        after: 4,
        intro: [{ text: "Bir stadyumdan elli bin kişi çıkıyor. İlk ne bozulur?", mood: "idea" }],
        answers: [
          { text: "Stadyumun bulunduğu hücre", reply: "Doğru. Yük eşit dağılmaz, insanlar da dağılmaz.", good: true },
          { text: "Her şey, aynı ölçüde", reply: "Öyle olsa hazırlanması kolaydı. Hiç öyle olmaz." },
          { text: "Ana veritabanı", reply: "O yalnız adları ve plakaları tutar. Sakin bir akşam geçiriyor." },
        ],
      },
    ],
    won: { text: "Herkes evine vardı. Bir yolcu algoritmaya beş yıldız verdi. Sonunda beni anlayan biri.", mood: "happy" },
    lost: { text: "Yolcu hâlâ yağmurda bekliyor. En dolu parçaya bak: onu aramalar mı doldurdu, konumlar mı?", mood: "worried" },
  },
});
