import { mAll } from "@/i18n/core";
import type { WaveResult } from "../simulation";
import { data } from "./data/web-crawler";
import type { LevelDef } from "./types";

/** Görülenler kümesi bu dalgada çalışıyor muydu? Bağlanmamış parça yük almaz, sayılmaz. */
const remembered = ({ loads }: WaveResult) => Object.keys(loads).some((id) => id.startsWith("seen-set-"));

/** Web Tarayıcı. Belge: docs/arena/levels/18-web-crawler.md · İngilizcesi: src/i18n/en/levels/web-crawler.json */
export const level: LevelDef | null = mAll<LevelDef>({
  id: "web-crawler",
  data,
  title: "Web Tarayıcı",
  blurb: "Bütün web'i oku. Kibarca, ve aynı sayfayı iki kez okumadan.",
  focus: "URL sırası, sitelere nazik davranmak, okunan sayfayı hatırlamak",
  waves: ["İlk adres listesi", "Kopya siteler", "DNS zorda", "Sonsuz takvim", "Baştan tarama"],

  rules: [
    { damage: "lost", why: "Tarama zincirinin bir halkası eksikti: sayfalar ya hiç inmedi ya da hiçbir yere kaydedilmedi.", hint: "Tarama için URL sırası, sayfa indirici, ayrıştırıcı ve MinIO bu sırayla birbirine bağlı olmalı." },
    { damage: "down", why: "Sayfalar toplandı, ama içlerinde arama yapılamadı.", hint: "Sayfalarda arama yapmak için ayrıştırıcıya bağlı bir Elasticsearch gerekir." },
    { damage: "duplicate", why: "Takvim 9999 yılına kadar okundu, sonra bir kez daha.", hint: "Okunan sayfaları hatırlamak için ayrıştırıcıdan sonra, URL sırasından önce bir görülenler kümesi gerekir." },
  ],

  // Tarama bir döngüdür: görülenler kümesi yalnız yeni linkleri URL sırasına geri yollar. Kafka belgeleri dizine taşır.
  wires: [["seen-set", "frontier"], ["kafka", "elasticsearch"]],
  worksWith: { fetcher: ["frontier"], parser: ["fetcher"], minio: ["fetcher", "parser"], "seen-set": ["fetcher", "parser"], elasticsearch: ["parser", "kafka"], kafka: ["parser"], "dns-cache": ["fetcher"] },
  feeds: { frontier: ["fetcher"], fetcher: ["parser"], "seen-set": ["frontier"], kafka: ["elasticsearch"] },

  cards: [
    {
      id: "importance", category: "Kapasite", icon: "★", needs: ["frontier"],
      title: "Önemli sayfalar önce",
      benefit: "Önemsiz sayfalar atlanır: bütün zincire %20 daha az sayfa düşer.",
      tradeoff: "Kimsenin link vermediği iyi sayfalar dizine girmez.",
      prerequisite: "Tahtada URL sırası",
    },
    {
      id: "contact", category: "Ağ", icon: "✉", needs: ["fetcher"],
      title: "İletişim sayfası",
      benefit: "Siteler kim olduğunu bilir, seni engellemez: aynı sayfa yeniden denenmez, sayfa indiricilerin yükü %15 azalır.",
      tradeoff: "Şikayetler artık senin e-posta adresine gelir.",
      prerequisite: "Tahtada sayfa indirici",
    },
  ],

  stars: { spent: 290, third: { text: "Hiçbir sayfa iki kez okunmasın: görülenler kümesi ilk dalgadan beri çalışsın", ok: (f) => f.history.every(remembered) } },

  story: {
    intro: [
      { text: "Son dalgada saniyede 58 istek var. Her istek, okuman gereken bir sayfa." },
      { text: "Bütçen $170. 5 dalga gelecek, sayfa başına sınır 900 ms." },
      { text: "Listende büyük bir haber sitesinden 200 sayfa var. Onları nasıl indirirsin?", mood: "idea" },
    ],
    answers: [
      { text: "Büyük siteleri atlarım", reply: "Haberi olmayan bir arama motoru. Huzurlu." },
      { text: "Teker teker, kısa aralarla; bu sırada başka siteler de okunur", reply: "Evet. Her siteye tek sıra. Hem kibar hem hızlı.", good: true },
      { text: "200'ünü aynı anda", reply: "Onlar buna saldırı der. Avukatları da." },
    ],
    checkpoints: [
      {
        after: 1,
        intro: [{ text: "Aynı haber kırk kopya sitede duruyor. Bunu nasıl fark edersin?", mood: "idea" }],
        answers: [
          { text: "Adresleri karşılaştırırım", reply: "Hepsi farklı. Numara da bu zaten." },
          { text: "İçeriğin imzasını karşılaştırırım", reply: "Doğru. İmza aynıysa haber de aynı, iş az.", good: true },
          { text: "Hepsini okurum, depo ucuz", reply: "Depo ucuz, indiricilerin değil." },
        ],
      },
      {
        after: 3,
        intro: [{ text: "Bir takvim sayfasında “sonraki gün” linki var. Sonrakinde de. Ne zaman durursun?", mood: "idea" }],
        answers: [
          { text: "Site başına bir derinlik sınırında, gördüklerime de bakarak", reply: "Güzel. Labirent, ancak yürümeye devam edersen sorundur.", good: true },
          { text: "Hiç, belki biri arar", reply: "3 Mart 8412'yi bugüne kadar arayan olmadı." },
          { text: "Takvim bitince", reply: "Bitmiyor." },
        ],
      },
    ],
    won: { text: "Dizin doldu, kimse de mektup yollamadı. Bir tarayıcı için bundan iyisi olmaz.", mood: "happy" },
    lost: { text: "Tarayıcı takıldı. Nedenini oku: bir halka mı eksik, bir yerde mi bekliyor, aynı sayfayı yine mi okuyor?", mood: "worried" },
  },
});
