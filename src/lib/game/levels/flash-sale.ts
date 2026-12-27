import { mAll } from "@/i18n/core";
import { data } from "./data/flash-sale";
import type { LevelDef } from "./types";

/** Flaş İndirim. Belge: docs/arena/levels/19-flash-sale.md · İngilizcesi: src/i18n/en/levels/flash-sale.json */
export const level: LevelDef | null = mAll<LevelDef>({
  id: "flash-sale",
  data,
  title: "Flaş İndirim",
  blurb: "Bin mağaza var, birinde indirim. Ötekilerin ruhu bile duymamalı.",
  focus: "Mağazaları podlara ayırma, atomik stok sayacı ve sipariş kuyruğu",
  waves: ["Sıradan bir salı", "Bir mağaza coştu", "Ayakkabı botları", "Beş yüz çift", "Öğlen on iki"],

  dial: {
    on: "autoscaler",
    title: "Otomatik ölçekleme",
    initial: "off",
    options: [
      { id: "off", off: true, label: "Kapalı", effect: "Yalnız satın aldığın sunucular çalışır. Yük artınca yardıma gelen olmaz." },
      { id: "cpu", label: "İşlemci yüküne göre", effect: "Sunucu yükünün %30'unu karşılar. Ama yeni sunucu 3 saniyede açılır: indirimin ilk saniyeleri kaçar." },
      { id: "schedule", label: "Takvime göre", effect: "Sunucu yükünün %30'unu karşılar. Yeni sunucular indirim başlamadan hazırdır." },
    ],
  },

  rules: [
    { damage: "down", hint: "Coşan mağaza herkesin yerini kaplıyor: istekler sunuculara, mağazaları podlara ayıran bir pod yönlendiriciden geçmeli.", why: "Coşan mağaza bütün sunucuyu tek başına doldurdu. Öteki 999 mağaza boş bir sayfaya baktı." },
    { damage: "duplicate", hint: "Son çifti iki kişi birden isteyecek: sunuculara bağlı bir stok sayacı gerek.", why: "Stokta bir çift kaldı, iki alıcı da “1 kaldı” yazısını gördü. 500 çift vardı, 540 çift satıldı." },
    { damage: "lost", hint: "Sunucu çökerse elindeki siparişler de gider: onları RabbitMQ'da tutup veritabanına yazan bir sipariş işçisi gerek.", why: "Sunucu çöktü, bellekte bekleyen siparişler onunla gitti. Alıcılar ödedi, depo hiçbir şey duymadı." },
    { damage: "down", hint: "İndirim öteki mağazaları da durdurur: istekler sunuculara bir pod yönlendiriciden geçmeli.", why: "Bütün mağazalar aynı sunucudaydı. Ayakkabıcı indirime girdi, çiçekçi de onunla kapandı." },
    { damage: "lost", hint: "Ölçekleyici yükü görünce uyanıyor: indirimin ilk saniyeleri kaçar. Ayarı ölçekleyicide değiştir.", why: "Yük saat 12.00.01'de geldi, yeni sunucular 12.00.04'te açıldı. En hızlı alıcılar en önce hata sayfası gördü." },
  ],

  // Çizimdeki yol: stoktan bir çift düşen sipariş doğrudan kuyruğa girer.
  wires: [["stock-counter", "rabbitmq"]],
  // Stoğu sunucular düşer; kuyruktaki siparişi işçi alır ve veritabanına yazar. Ölçekleyici sunucuları çoğaltır.
  worksWith: {
    "stock-counter": ["node", "go", "java"],
    rabbitmq: ["node", "go", "java", "stock-counter"],
    "order-worker": ["rabbitmq"],
    autoscaler: ["node", "go", "java", "pod-router"],
  },
  feeds: { rabbitmq: ["order-worker"], "order-worker": ["mysql", "cassandra"] },

  cards: [
    {
      id: "virtual-queue", category: "Ağ", icon: "№",
      title: "İndirim için sıra numarası",
      benefit: "Alıcılar numara alıp bekler: her dalgada tepe istek %20 azalır.",
      tradeoff: "Numarası gelmeyen alıcı ürünü geç görür.",
      prerequisite: "Gerekmez",
    },
    {
      id: "rehearsal", category: "Kapasite", icon: "↺", needs: ["autoscaler"],
      title: "Genel prova",
      benefit: "Geçen yılın indirimi bir gece önce oynatılır, kaç sunucu gerektiği bilinir: ölçekleyici yükün %30'u yerine %40'ını karşılar.",
      tradeoff: "Ölçekleyici kapalıysa ya da sunuculara bağlı değilse işe yaramaz.",
      prerequisite: "Tahtada otomatik ölçekleyici",
    },
  ],

  stars: { spent: 330, third: { text: "Mağazalar hiçbir dalgada 200 ms'den uzun beklemesin", ok: (f) => f.history.every((h) => h.latencyMs <= 200) } },

  story: {
    intro: [
      { text: "Soru: öğlen indirim var. Saniyede 112 istek gelecek, üçte biri satın almak istiyor." },
      { text: "Bütçen $75. 5 dalga gelecek, sınır 400 ms." },
      { text: "Stokta 500 çift var. Tam 500 çift sattığından nasıl emin olursun?", mood: "idea" },
    ],
    answers: [
      { text: "Stoğu okurum, sonra bir azaltırım", reply: "İki alıcı aynı anda “1 kaldı” yazısını okur. İkisi de mutlu, şimdilik." },
      { text: "Önce satarım, sonra özür dilerim", reply: "Özür, ayakkabıdan pahalıya gelir." },
      { text: "Tek adımda bir azaltırım, sıfır değilse satarım", reply: "Doğru. Sayaç hayır der, hem de hızlı der.", good: true },
    ],
    checkpoints: [
      {
        after: 1,
        intro: [{ text: "Bin mağazadan biri coştu, isteklerin çoğu ona geliyor. Öteki 999 ne olacak?", mood: "idea" }],
        answers: [
          { text: "Coşan mağazayı kapatırım", reply: "O senin en iyi müşterin." },
          { text: "Beklerler, topu topu bir saat", reply: "O saat onların da saati." },
          { text: "Başka podlardalar, fark etmezler", reply: "Evet. Araya duvar örmek, 999 mağazadan özür dilemekten ucuz.", good: true },
        ],
      },
      {
        after: 3,
        intro: [{ text: "İndirimin öğlen başlayacağını biliyorsun. Sunucuları ne zaman eklersin?", mood: "idea" }],
        answers: [
          { text: "Öğleden önce", reply: "Güzel. Saat afişte yazıyor. Okuman serbest.", good: true },
          { text: "Yük artınca", reply: "Yük 12.00.01'de artar. Sunucular 12.00.04'te hazır olur." },
          { text: "İlk şikâyetlerden sonra", reply: "Bir klasik. Şikâyet de bol olur." },
        ],
      },
    ],
    won: { text: "Beş yüz çift, beş yüz sipariş. Öteki mağazalar bugün bir şey mi oldu diye soruyor.", mood: "happy" },
    lost: { text: "İndirim bitti, hasarı kaldı. Ayakkabıcıdan başka kimin canı yandı, ona bak.", mood: "worried" },
  },
});
