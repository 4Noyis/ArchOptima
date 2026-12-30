import { mAll } from "@/i18n/core";
import type { WaveResult } from "../simulation";
import { data } from "./data/photo-meta";
import type { LevelDef } from "./types";

/** Resimler bu dalgada ne yüklenirken ne izlenirken sunuculardan geçti. */
const direct = ({ loads }: WaveResult) => ["cdn-", "presigner-"].every((part) => Object.keys(loads).some((id) => id.startsWith(part)));

/** Fotoğraf Paylaşımı. Belge: docs/arena/levels/08-photo-meta.md · İngilizcesi: src/i18n/en/levels/photo-meta.json */
export const level: LevelDef | null = mAll<LevelDef>({
  id: "photo-meta",
  data,
  title: "Fotoğraf Paylaşımı",
  blurb: "Resimler ağırdır. Onları sunucularından uzak tut.",
  focus: "Doğrudan yükleme, arka plan işi ve CDN",
  waves: ["Yükleme saati", "Tatil albümleri", "Filtre modası", "Bozuk sürüm", "Ünlünün fotoğrafı"],

  dial: {
    on: "presigner",
    title: "Yükleme linkinin ömrü",
    initial: "day",
    options: [
      { id: "minutes", label: "3 dakika, tek dosya", effect: "Sızan link birkaç dakika sonra işe yaramaz." },
      { id: "day", label: "1 gün", effect: "Çalışır. Ama sızan linkle spam yüklenir: depoya, kuyruğa ve küçük resim işçisine 3 kat resim gelir." },
      { id: "forever", label: "Süresiz", effect: "Yabancılar depoyu doldurur: yükleme izni servisi tahtadayken her dalga kaybedilir." },
    ],
  },

  rules: [
    { damage: "lost", why: "Resimlerin konacağı bir depo yoktu.", hint: "Resimler için istemciye bağlı bir MinIO gerekir." },
    { damage: "late", why: "Küçük resimleri arka planda hazırlayan yoktu: albümler boş kareyle açıldı.", hint: "Küçük resimler için RabbitMQ ve ona bağlı bir küçük resim işçisi gerekir." },
    { damage: "unsafe", why: "Yükleme linkleri hiç kapanmadı: yabancılar depoyu kendi dosyalarıyla doldurdu.", hint: "Yükleme linkinin bir süresi olmalı. Ayar, yükleme izni servisinin üstünde." },
  ],

  // Resim sunucuya uğramaz: istemci doğrudan depoya yükler, CDN depodan okur, depo yeni dosyayı kuyruğa bildirir.
  wires: [["client", "minio"], ["cdn", "minio"], ["minio", "rabbitmq"]],
  // İzni sunucu verir, dosyayı istemci yükler; küçük resim işini "dosya geldi" haberi başlatır.
  worksWith: { presigner: ["node", "go", "java"], minio: ["client"], rabbitmq: ["minio", "node", "go", "java"], thumbnailer: ["rabbitmq"] },
  // Küçük resimler de depoya konur.
  feeds: { rabbitmq: ["thumbnailer"], thumbnailer: ["minio"] },

  cards: [
    {
      id: "lazy", category: "Kapasite", icon: "◔", needs: ["thumbnailer"],
      title: "Küçük resmi ilk bakışta hazırla",
      benefit: "Kimsenin açmadığı resim küçültülmez: küçük resim işçisinin yükü yarıya iner.",
      tradeoff: "Resme ilk bakan kişi biraz bekler.",
      prerequisite: "Tahtada küçük resim işçisi",
    },
    {
      id: "batch", category: "Veri", icon: "♥",
      title: "Beğenileri toplu yaz",
      benefit: "Beğeniler tek tek değil, gruplar halinde yazılır: veritabanı yazmaları %30 azalır.",
      tradeoff: "Beğeni sayısı birkaç saniye geriden gelir.",
      prerequisite: "Yok",
    },
  ],

  stars: { spent: 400, third: { text: "Hiçbir dalgada sunuculardan resim geçmesin (CDN ve yükleme izni servisi ilk dalgadan beri çalışsın)", ok: (f) => f.history.every(direct) } },

  story: {
    intro: [
      { text: "Fotoğraf uygulamasına saniyede 90 istek bekliyoruz. Onda biri, birkaç megabaytlık bir yükleme." },
      { text: "Bütçen $195. 5 dalga gelecek, sınır 400 ms." },
      { text: "Resim depoya nasıl girsin?", mood: "idea" },
    ],
    answers: [
      { text: "Veritabanına, bir blob olarak", reply: "Veritabanı bunu unutmaz. Her sorguda, sonsuza dek." },
      { text: "Kısa ömürlü bir linkle, doğrudan", reply: "Evet. Sunucu imzalar, ağır işi depo yapar.", good: true },
      { text: "Uygulama sunucusunun içinden", reply: "O zaman sunucun çok pahalı bir kablo olur." },
    ],
    checkpoints: [
      {
        after: 1,
        intro: [{ text: "Biri yükleme linkini herkese açık bir foruma koydu. Zararı ne sınırlar?", mood: "worried" }],
        answers: [
          { text: "Tek bir yeni dosyaya izin vermesi ve çabuk bitmesi", reply: "Güzel. Onlar okuyana kadar bir değeri kalmaz.", good: true },
          { text: "Linkin uzun ve tahmin edilemez olması", reply: "Tahmin etmeye gerek yok. Link forumda duruyor." },
          { text: "Mesajı silmelerini rica etmek", reply: "Silerler. Bir haftaya." },
        ],
      },
      {
        after: 3,
        intro: [{ text: "Bozuk bir sürüm sunuculardan birini düşürecek. Kaç sunucu gerekir?", mood: "worried" }],
        answers: [
          { text: "Çok güçlü bir tane", reply: "Bozuk sürüm de tam ona yüklenir." },
          { text: "Yüke yetecek kadar", reply: "Kâğıt üstünde doğru. Sonra biri eksilir." },
          { text: "Yüke yetecek kadar, artı bir", reply: "Doğru. Kalanlar hiç duraksamadan devam eder.", good: true },
        ],
      },
    ],
    won: { text: "Albümler güvende, kalpler sayıldı. Kulüp başkanı işimi beğendi. Ben onunkini beğenmedim.", mood: "happy" },
    lost: { text: "Beğeniler havada kaldı. Önce nedenini oku. Sonra kendine sor: sunucuların hâlâ resim mi taşıyor?", mood: "worried" },
  },
});
