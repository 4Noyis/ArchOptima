/**
 * Senaryolar: kolaydan zora sıralı. Her senaryo farklı bir trafik profili (okuma/yazma payı, ani yükselme),
 * önbelleğe uygunluk (Redis isabeti), gecikme hedefi ve dalga konuları (olaylar) içerir.
 * Sıra ve kademeler, testlerdeki otomatik oyuncularla ölçülerek ayarlandı (tests/game-scenarios.test.ts).
 * Tüm sayılar oyun varsayımıdır; gerçek benchmark değildir.
 */
import { mAll, tTr, type T } from "@/i18n/core";
import { SHOP, type ComponentKind } from "./components";
import type { EventId } from "./events";
import { LEVEL_ORDER, LEVELS } from "./levels";
import type { LevelDef } from "./levels/types";

export type Wave = { requests: number; seconds: number; readShare: number; spike: number; label: string; /** Başarıyla geçilince kazanılan bütçe. */ reward: number; /** Bu aşamanın istek dışındaki konusu. */ event?: EventId; /** Bölümün yük modeline ek değerler. */ x?: Readonly<Record<string, number>>; /** Bu dalgada çalışmayan parça sayısı. */ down?: Readonly<Partial<Record<ComponentKind, number>>>; /** Bu dalgada çalışmayan veritabanı düğümü sayısı. */ dbDown?: number; /** Yalnız gösterim: olayın düşürdüğü tür → işini devralan tür (devralan yoksa null). Hesap değişmez; ilk parça tahtada arızalı görünür, yükü yedeğinde yazar. */ struck?: Readonly<Partial<Record<ComponentKind, ComponentKind | null>>> };
export type Tier = "kolay" | "orta" | "zor" | "uzman";
export type Scenario = {
  id: string;
  title: string;
  tier: Tier;
  /** Kademe içindeki sıra (1 = kademenin en kolayı). */
  stars: number;
  /** Sistemin kısa tanımı. */
  blurb: string;
  /** Oyuncunun bu senaryoda karşılaşacağı asıl konu. */
  focus: string;
  objective: string;
  /** Başlangıç kurulum bütçesi (kurgu $). */
  budget: number;
  latencyGoalMs: number;
  /** Redis temel isabet oranı: verinin önbelleğe ne kadar uygun olduğu. */
  cacheHit: number;
  waves: readonly Wave[];
  /** Bu bölümde satılan bileşenler. Tasarımı docs/arena/levels altında; yoksa ortak katalog kullanılır. */
  catalog?: readonly ComponentKind[];
  /** Bölüm sözleşmesiyle yazılmışsa (levels/): yük modeli, kurallar, ayar, kartlar, yıldızlar. */
  level?: LevelDef;
};
/** Senaryonun mağazası. */
export const catalogOf = (sc: Scenario): readonly ComponentKind[] => sc.catalog ?? SHOP;

export const TIER_ORDER: Tier[] = ["kolay", "orta", "zor", "uzman"];
/* Kademe kimlikleri çeviri tablolarının dışında tanımlanır: kimlikler çevrilmez. */
const [EASY, MEDIUM, HARD, EXPERT] = TIER_ORDER;

export const TIERS: { id: Tier; label: string; hint: string }[] = mAll<{ id: Tier; label: string; hint: string }[]>([
  { id: EASY, label: "Kolay", hint: "Geniş bütçe, rahat gecikme hedefi, okuma ağırlıklı trafik." },
  { id: MEDIUM, label: "Orta", hint: "Önbellek ve yük dengeleme şart; olaylar planı bozar." },
  { id: HARD, label: "Zor", hint: "Sıkı gecikme hedefleri, yazma yükü ve sert ani yükselmeler." },
  { id: EXPERT, label: "Uzman", hint: "Veri katmanının sınırında oynanır; her kart ve dolar önemli." },
]);

const w = (requests: number, readShare: number, spike: number, reward: number, event: EventId, label: string): Wave => ({ requests, seconds: 10, readShare, spike, label, reward, event });
const goal = (ms: number, t: T = tTr) => t("Tüm istekleri karşıla ve tahmini gecikmeyi {ms} ms altında tut.", { ms });

export const URL_SHORTENER: Scenario = mAll<Scenario>({
  id: "url-shortener", title: "URL Kısaltıcı", tier: EASY, stars: 4,
  blurb: "Kısa link üretir ve yönlendirir. Okumalar baskın, linkler önbelleğe çok uygun.",
  focus: "HAProxy ile yatay ölçekleme, Redis ve veritabanı seçimi",
  objective: goal(500), budget: 100, latencyGoalMs: 500, cacheHit: 0.65,
  waves: [
    w(100, 0.8, 1, 30, "campaign", "İlk ziyaretçiler"),
    w(220, 0.7, 1.05, 40, "bots", "Bağlantı paylaşımı"),
    w(400, 0.8, 1.1, 50, "coldCache", "Sosyal medya dalgası"),
    w(650, 0.7, 1.2, 60, "serverCrash", "Yazma trafiği"),
    w(900, 0.85, 1.25, 0, "hotKey", "Viral zirve"),
  ],
});

/** Eski ortak motorla oynanan senaryolar; bir bölüm levels/ altında yazılınca onun yerini alır. */
const CLASSIC: readonly Scenario[] = mAll<readonly Scenario[]>([
  /* ------------------------------ Kolay ------------------------------ */
  {
    id: "blog", title: "Kişisel Blog", tier: EASY, stars: 1,
    blurb: "Çok okur, az yazı. Aynı yazıyı ikinci kez okutmak neden bedavaya gelmeli, burada görürsün.",
    focus: "Önbellek: aynı cevabı veritabanına iki kez sormamak",
    objective: goal(600), budget: 100, latencyGoalMs: 600, cacheHit: 0.75,
    waves: [
      w(80, 0.92, 1, 30, "campaign", "Açılış yazısı"),
      w(160, 0.92, 1.05, 40, "coldCache", "Tema güncellemesi"),
      w(260, 0.9, 1.1, 50, "hotKey", "Popüler yazı"),
      w(360, 0.9, 1.15, 0, "bots", "Arama motoru taraması"),
    ],
    // Kafka bilerek var: işe yarar görünür ama bu bölümün yükü okumadır.
    catalog: ["varnish", "nginx", "python", "node", "redis", "memcached", "kafka", "sqlite", "mysql"],
  },
  {
    id: "pastebin", title: "Pastebin", tier: EASY, stars: 2,
    blurb: "Kullanıcılar metin parçaları kaydeder ve paylaşır. Yazmalar URL kısaltıcıdan daha yoğun.",
    focus: "Yazma payı ve veritabanının yazma kapasitesi",
    objective: goal(500), budget: 110, latencyGoalMs: 500, cacheHit: 0.6,
    waves: [
      w(100, 0.65, 1, 30, "campaign", "İlk kullanıcılar"),
      w(200, 0.65, 1.05, 40, "gcPause", "Büyük yapıştırmalar"),
      w(320, 0.7, 1.1, 50, "bots", "Spam botları"),
      w(450, 0.7, 1.15, 60, "dbBackup", "Gece yedeği"),
      w(560, 0.72, 1.2, 0, "hotKey", "Sızan log dosyası"),
    ],
  },
  {
    id: "weather-api", title: "Hava Durumu API'si", tier: EASY, stars: 3,
    blurb: "Şehir başına tahminler dakikada bir değişir; neredeyse tüm trafik önbellekten karşılanabilir.",
    focus: "Önbelleğe çok uygun veri ve gecikme hedefi",
    objective: goal(400), budget: 150, latencyGoalMs: 400, cacheHit: 0.8,
    waves: [
      w(150, 0.95, 1, 30, "regionLag", "Sabah işe gidiş"),
      w(300, 0.95, 1.1, 40, "coldCache", "Model güncellemesi"),
      w(500, 0.96, 1.15, 50, "noisyNeighbor", "Fırtına uyarısı"),
      w(700, 0.96, 1.25, 60, "bots", "Kazıyıcı uygulamalar"),
      w(820, 0.97, 1.25, 0, "hotKey", "Kasırga takibi"),
    ],
  },
  URL_SHORTENER,
  /* ------------------------------ Orta ------------------------------ */
  {
    id: "chat", title: "Sohbet Uygulaması", tier: MEDIUM, stars: 1,
    blurb: "Her mesaj bir yazma; kullanıcılar anlık yanıt bekler.",
    focus: "Yüksek yazma payı ve sıkı gecikme hedefi",
    objective: goal(280), budget: 130, latencyGoalMs: 280, cacheHit: 0.55,
    waves: [
      w(100, 0.6, 1, 30, "regionLag", "Uluslararası kullanıcılar"),
      w(200, 0.6, 1.1, 40, "gcPause", "Medya önizlemeleri"),
      w(360, 0.58, 1.2, 50, "campaign", "Grup sohbetleri"),
      w(480, 0.6, 1.25, 60, "noisyNeighbor", "Bildirim işçileri"),
      w(600, 0.6, 1.3, 0, "serverCrash", "Bayram mesajları"),
    ],
  },
  {
    id: "ticketing", title: "Konser Bileti Satışı", tier: MEDIUM, stars: 2,
    blurb: "Satış açıldığı saniye herkes aynı anda gelir; rezervasyonlar veritabanına yazılır.",
    focus: "Sert ani yükselme (spike) ve yazma baskısı",
    objective: goal(450), budget: 120, latencyGoalMs: 450, cacheHit: 0.6,
    waves: [
      w(120, 0.75, 1.1, 30, "campaign", "Ön kayıt"),
      w(260, 0.75, 1.3, 40, "bots", "Karaborsa botları"),
      w(420, 0.75, 1.4, 50, "dbBackup", "Rapor sorgusu"),
      w(600, 0.76, 1.45, 60, "serverCrash", "Ödeme servisi çöktü"),
      w(800, 0.78, 1.5, 0, "hotKey", "Satış başladı"),
    ],
  },
  {
    id: "photo-meta", title: "Fotoğraf Paylaşımı", tier: MEDIUM, stars: 3,
    blurb: "Dosyalar nesne deposunda; oyunun konusu beğeni, etiket ve albüm meta verisi.",
    focus: "Node.js/Go dengesi ve çalışma zamanı duraklamaları",
    objective: goal(400), budget: 120, latencyGoalMs: 400, cacheHit: 0.65,
    waves: [
      w(150, 0.8, 1, 30, "gcPause", "Yükleme saati"),
      w(320, 0.8, 1.1, 40, "campaign", "Etiket kampanyası"),
      w(520, 0.82, 1.15, 50, "noisyNeighbor", "Küçük resim işçileri"),
      w(740, 0.82, 1.2, 60, "serverCrash", "Sürüm hatası"),
      w(950, 0.85, 1.25, 0, "hotKey", "Ünlü paylaşımı"),
    ],
  },
  {
    id: "news-feed", title: "Haber Akışı", tier: MEDIUM, stars: 4,
    blurb: "Kişiselleştirilmiş ana sayfa; manşetler herkesin akışında aynı anda patlar.",
    focus: "Sıcak içerik, bot trafiği ve önbellek soğuması",
    objective: goal(400), budget: 110, latencyGoalMs: 400, cacheHit: 0.65,
    waves: [
      w(150, 0.85, 1, 30, "campaign", "Sabah bülteni"),
      w(300, 0.85, 1.1, 40, "bots", "Haber toplayıcı botlar"),
      w(500, 0.85, 1.15, 50, "coldCache", "Akış algoritması güncellemesi"),
      w(750, 0.86, 1.2, 60, "dbBackup", "Arşiv yedeği"),
      w(1000, 0.88, 1.3, 0, "hotKey", "Son dakika"),
    ],
  },
  /* ------------------------------ Zor ------------------------------ */
  {
    id: "leaderboard", title: "Oyun Skor Tablosu", tier: HARD, stars: 1,
    blurb: "Maç biter bitmez skorlar yazılır, sıralama hemen okunur.",
    focus: "Yazma ağırlığı ile düşük gecikmeyi birlikte tutmak",
    objective: goal(250), budget: 130, latencyGoalMs: 250, cacheHit: 0.6,
    waves: [
      w(100, 0.6, 1, 30, "regionLag", "Küresel sunucular"),
      w(200, 0.6, 1.1, 40, "campaign", "Haftalık turnuva"),
      w(320, 0.62, 1.2, 50, "gcPause", "Başarım hesaplama"),
      w(420, 0.62, 1.25, 60, "dbBackup", "Sezon arşivi"),
      w(520, 0.65, 1.3, 70, "bots", "Hileli istemciler"),
      w(600, 0.65, 1.35, 0, "noisyNeighbor", "Final maçı"),
    ],
  },
  {
    id: "flash-sale", title: "E-ticaret Flaş İndirim", tier: HARD, stars: 2,
    blurb: "Ürün sayfaları çok okunur, sepet ve sipariş yazılır; indirim saatinde trafik katlanır.",
    focus: "Altı dalga boyunca bütçeyi ölçekleme planına yaymak",
    objective: goal(400), budget: 120, latencyGoalMs: 400, cacheHit: 0.65,
    waves: [
      w(150, 0.8, 1, 30, "campaign", "Vitrin açıldı"),
      w(300, 0.8, 1.15, 40, "bots", "Fiyat kazıyıcılar"),
      w(500, 0.8, 1.25, 50, "coldCache", "Katalog yenilendi"),
      w(750, 0.8, 1.35, 60, "gcPause", "Sepet servisi"),
      w(1000, 0.82, 1.4, 70, "serverCrash", "Ödeme anı"),
      w(1250, 0.85, 1.5, 0, "hotKey", "%90 indirimli ürün"),
    ],
  },
  {
    id: "autocomplete", title: "Arama Otomatik Tamamlama", tier: HARD, stars: 3,
    blurb: "Her tuş vuruşu bir istek; öneriler önbelleğe çok uygun ama yanıt anında gelmeli.",
    focus: "Çok sıkı gecikme hedefi: düşük doluluk ve Go sunucuları",
    objective: goal(200), budget: 130, latencyGoalMs: 200, cacheHit: 0.85,
    waves: [
      w(200, 0.97, 1, 30, "regionLag", "Mobil klavyeler"),
      w(400, 0.97, 1.1, 40, "gcPause", "Yeni dil modeli"),
      w(650, 0.97, 1.2, 50, "coldCache", "Sözlük yeniden yüklendi"),
      w(900, 0.97, 1.25, 60, "noisyNeighbor", "Dizin oluşturma"),
      w(1150, 0.98, 1.3, 70, "bots", "Sorgu kazıyıcılar"),
      w(1400, 0.98, 1.35, 0, "hotKey", "Gündem araması"),
    ],
  },
  /* ------------------------------ Uzman ------------------------------ */
  {
    id: "ledger", title: "Ödeme Defteri", tier: EXPERT, stars: 1,
    blurb: "Her işlem tutarlı yazılmalı; bakiyeler önbelleğe zor girer.",
    focus: "Zayıf önbellek, ağır yazma: veritabanı kapasitesini kartlarla büyütmek",
    objective: goal(300), budget: 110, latencyGoalMs: 300, cacheHit: 0.4,
    waves: [
      w(120, 0.55, 1, 30, "campaign", "Maaş günü"),
      w(220, 0.55, 1.1, 40, "regionLag", "Yurt dışı kartlar"),
      w(330, 0.55, 1.2, 50, "dbBackup", "Mutabakat raporu"),
      w(430, 0.56, 1.25, 60, "bots", "Kart deneme saldırısı"),
      w(530, 0.58, 1.3, 70, "serverCrash", "Sağlayıcı kesintisi"),
      w(620, 0.6, 1.35, 0, "noisyNeighbor", "Kara Cuma"),
    ],
  },
  {
    id: "telemetry", title: "Analitik Toplama", tier: EXPERT, stars: 2,
    blurb: "Cihazlar olay gönderir, panolar ara sıra okur: trafiğin çoğu yazma.",
    focus: "Yazma ağırlıklı trafik: Redis neredeyse işe yaramaz",
    objective: goal(500), budget: 120, latencyGoalMs: 500, cacheHit: 0.5,
    waves: [
      w(80, 0.3, 1, 30, "gcPause", "SDK yayına çıktı"),
      w(165, 0.25, 1.05, 40, "campaign", "Yeni olay türleri"),
      w(250, 0.25, 1.1, 50, "noisyNeighbor", "Toplu işleme"),
      w(330, 0.2, 1.15, 60, "dbBackup", "Günlük arşiv"),
      w(400, 0.2, 1.2, 70, "regionLag", "Asya cihazları"),
      w(470, 0.2, 1.25, 0, "serverCrash", "Sürüm hatası"),
    ],
  },
  {
    id: "global-launch", title: "Küresel Ürün Lansmanı", tier: EXPERT, stars: 3,
    blurb: "Yedi dalga, neredeyse tüm olay türleri ve en yüksek trafik: önceki senaryoların sınavı.",
    focus: "Her şeyi birlikte yönetmek: ölçek, önbellek, arıza ve gecikme",
    objective: goal(280), budget: 150, latencyGoalMs: 280, cacheHit: 0.7,
    waves: [
      w(200, 0.85, 1, 30, "regionLag", "Asya açılışı"),
      w(400, 0.85, 1.1, 40, "bots", "Bekleme listesi botları"),
      w(650, 0.85, 1.2, 50, "coldCache", "Lansman sürümü"),
      w(900, 0.86, 1.25, 60, "gcPause", "Canlı yayın"),
      w(1150, 0.86, 1.3, 70, "dbBackup", "Avrupa yedeği"),
      w(1500, 0.88, 1.35, 80, "serverCrash", "Bölge kesintisi"),
      w(1700, 0.9, 1.4, 0, "hotKey", "Herkes aynı sayfada"),
    ],
  },
]);

/** Bölüm tanımından senaryo. */
const fromLevel = (l: LevelDef): Scenario => ({
  id: l.id, title: l.title, tier: l.data.tier, stars: l.data.stars, blurb: l.blurb, focus: l.focus,
  objective: goal(l.data.latencyGoalMs), budget: l.data.budget, latencyGoalMs: l.data.latencyGoalMs, cacheHit: l.data.cacheHit,
  waves: l.data.waves.map((wave, i) => ({ ...wave, seconds: 10, label: l.waves[i] })),
  catalog: l.data.catalog, level: l,
});
const orderOf = (id: string) => (LEVEL_ORDER as readonly string[]).indexOf(id);
/** Oyundaki senaryolar: kademeye, sonra tasarımdaki sıraya göre. Yıldız sayısı kademe içindeki sıradır. */
export const SCENARIOS: readonly Scenario[] = [...CLASSIC.filter((s) => !LEVELS[s.id]), ...Object.values(LEVELS).map(fromLevel)]
  .sort((a, b) => TIER_ORDER.indexOf(a.tier) - TIER_ORDER.indexOf(b.tier) || orderOf(a.id) - orderOf(b.id))
  .map((s, _, all) => ({ ...s, stars: all.filter((x) => x.tier === s.tier).findIndex((x) => x.id === s.id) + 1 }));

/** Öğretici bölüm: numaralı senaryolardan ayrıdır; adımları tutorial.ts içinde. */
export const TUTORIAL: Scenario = mAll<Scenario>({
  id: "tutorial", title: "Öğretici", tier: EASY, stars: 0,
  blurb: "Mimar ile adım adım ilk sistemini kur.",
  focus: "Yerleştir, bağla, dalgayı başlat, kart seç",
  objective: goal(600), budget: 100, latencyGoalMs: 600, cacheHit: 0.75,
  waves: [
    w(150, 0.9, 1, 50, "campaign", "İlk deneme"),
    w(340, 0.9, 1, 0, "coldCache", "Küçük kalabalık"),
  ],
  catalog: ["nginx", "python", "node", "redis", "memcached", "sqlite", "mysql"],
});
export const isScenario = (id: string) => id === TUTORIAL.id || SCENARIOS.some((s) => s.id === id);

export const scenarioById = (id: string): Scenario => (id === TUTORIAL.id ? TUTORIAL : (SCENARIOS.find((s) => s.id === id) ?? URL_SHORTENER));
/** Önerilen sırada senaryo numarası (1'den başlar). */
export const scenarioNumber = (id: string) => SCENARIOS.findIndex((s) => s.id === id) + 1;
