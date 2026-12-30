import { mAll } from "@/i18n/core";
import { data } from "./data/video";
import type { LevelDef } from "./types";

/** Video Platformu. Belge: docs/arena/levels/16-video.md · İngilizcesi: src/i18n/en/levels/video.json */
export const level: LevelDef | null = mAll<LevelDef>({
  id: "video",
  data,
  title: "Video Platformu",
  blurb: "Bir yükleme on dosya olur, her izleme para yer.",
  focus: "Kodlama kuyruğu, yayın kaynağı ve CDN faturası",
  waves: ["İlk dönem", "Sınav haftası", "Konuk dersi", "Herkes başka derse çalışıyor", "Bir ders yayıldı"],

  dial: {
    on: "cdn",
    title: "CDN'e ne gitsin",
    initial: "all",
    options: [
      { id: "all", label: "Her şey", effect: "Yayın sunucusuna hiçbir yayın inmez. Ama fatura her dalgadan sonra $20." },
      { id: "popular", label: "Yalnız popüler videolar", effect: "Çok izlenenler CDN'den, kalanı yayın sunucusundan gider. Fatura her dalgadan sonra $6." },
      { id: "none", label: "Hiçbir şey", effect: "Fatura yok, her yayını yayın sunucusu taşır. Herkes aynı videoyu açınca (3. ve 5. dalga) dalga kaybedilir." },
    ],
  },

  rules: [
    { damage: "down", why: "Videoları saklayan ya da yayınlayan parça yoktu: ekran karanlık kaldı.", hint: "İzlemek için MinIO ile yayın sunucusu gerekir: ikisi de istemciye, yayın sunucusu MinIO'ya da bağlı olmalı." },
    { damage: "late", why: "Yüklenen dersi kodlayan yoktu: video yayına hiç giremedi.", hint: "Yüklenen dersler için RabbitMQ ile ona ve MinIO'ya bağlı bir video kodlayıcı gerekir." },
    { damage: "late", why: "Tek video kodlayıcı çöktü: konuk dersi yarım kaldı.", hint: "Biri çökerken iş sürsün: RabbitMQ'ya bağlı iki video kodlayıcı gerekir." },
    { damage: "late", why: "İzleyicilerin yarısı aynı konuk dersini açtı. Görüntü hepsine uzaktaki yayın sunucusundan geldi ve takılıp durdu.", hint: "Konuk dersi CDN'den gitmeli: CDN gerekir, ayarı “Hiçbir şey” olamaz." },
    { damage: "late", why: "Dört izleyiciden üçü aynı dersi açtı. Görüntü hepsine uzaktaki yayın sunucusundan geldi ve takılıp durdu.", hint: "Yayılan ders CDN'den gitmeli: CDN gerekir, ayarı “Hiçbir şey” olamaz." },
  ],

  // Görüntü sunuculara uğramaz: istemci yayını CDN'den ya da kaynağından açar, dersi doğrudan depoya yükler; depo yeni dosyayı kuyruğa bildirir.
  wires: [["client", "stream-origin"], ["cdn", "stream-origin"], ["client", "minio"], ["minio", "rabbitmq"]],
  worksWith: { "stream-origin": ["client", "cdn"], minio: ["client"], presigner: ["node", "go", "java"], rabbitmq: ["minio", "node", "go", "java"], encoder: ["rabbitmq"] },
  // Yayın sunucusu depodan okur; kodlanan video depoya döner.
  feeds: { "stream-origin": ["minio"], rabbitmq: ["encoder"], encoder: ["minio"] },

  cards: [
    {
      id: "onDemand", category: "Kapasite", icon: "◑", needs: ["encoder"],
      title: "İstendikçe kodla",
      benefit: "Az izlenen videolar tek çözünürlükte hazırlanır: video kodlayıcıların yükü %30 azalır.",
      tradeoff: "Eski bir dersi ilk açan kişi düşük kaliteyle başlar.",
      prerequisite: "Tahtada video kodlayıcı",
    },
    {
      id: "offPeak", category: "Ekonomi", icon: "☾", needs: ["cdn"],
      title: "CDN'i gece doldur",
      benefit: "Popüler videolar sakin saatte kopyalanır: CDN yayınların 10 puan fazlasını taşır, faturası her dalga $2 azalır.",
      tradeoff: "Ayar “Hiçbir şey” ise etkisi yok; “Her şey” ise yalnız fatura azalır.",
      prerequisite: "Tahtada CDN",
    },
  ],

  stars: { spent: 420, third: { text: "CDN faturaları toplamda en çok $20 olsun", ok: (f) => f.history.reduce((sum, wave) => sum + (wave.bill ?? 0), 0) <= 20 } },

  story: {
    intro: [
      { text: "Bir video platformu saniyede 163 istek bekliyor, yarısı bir yayın açıyor." },
      { text: "Bütçen $210. 5 dalga gelecek, sınır 380 ms. CDN her dalgadan sonra fatura keser." },
      { text: "Birkaç videoyu herkes izliyor, binlercesini neredeyse kimse. CDN'e ne koyarsın?", mood: "idea" },
    ],
    answers: [
      { text: "Hiçbirini, çok pahalı", reply: "O zaman yayılan tek bir ders, yayın sunucunu doldurmaya yeter." },
      { text: "Hepsini, ne olur ne olmaz", reply: "İzleyici için güvenli. Cüzdanın da seninle birlikte izler." },
      { text: "Popüler olanları", reply: "Doğru. CDN, ancak çok kişi aynı dosyayı isteyince kendini öder.", good: true },
    ],
    checkpoints: [
      {
        after: 1,
        intro: [{ text: "Kodlayıcı bir ders için uzun süre çalışıyor. Bunu nasıl hızlandırırsın?", mood: "idea" }],
        answers: [
          { text: "API'ye daha güçlü bir sunucu alırım", reply: "API kodlama yapmıyor. O da senin gibi bekliyor." },
          { text: "Dersleri kısaltmalarını isterim", reply: "Bunu deneyen ilk kişi sen değilsin." },
          { text: "Dersi parçalara böler, parçaları yan yana kodlarım", reply: "Evet. On işçi, on parça, tek bir kısa bekleyiş.", good: true },
        ],
      },
      {
        after: 3,
        intro: [{ text: "Yine sınavlar var. Herkes başka bir eski dersi izliyor. CDN'de ne olur?", mood: "idea" }],
        answers: [
          { text: "Çoğu orada yoktur, iş yayın sunucusuna kalır", reply: "Doğru. Az izlenen video her zaman eve döner.", good: true },
          { text: "Videolar kısalır", reply: "Ben de öyle ummuştum." },
          { text: "Hiçbir şey, hepsi CDN'de", reply: "Ancak her dalgadan sonra bunun parasını ödersen. Hem de iki kişinin izlediği dersler için." },
        ],
      },
    ],
    won: { text: "Ders bütün internete yayıldı. Profesör artık imza dağıtıyor. Fatura da fena değil.", mood: "happy" },
    lost: { text: "Görüntü dondu. Nedenini oku: yükleme yolu mu tıkandı, izleme yolu mu?", mood: "worried" },
  },
});
