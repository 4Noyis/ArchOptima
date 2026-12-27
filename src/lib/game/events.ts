/**
 * Dalga olayları: her aşamada istek sayısının yanında farklı bir konu (bot, önbellek, arıza…).
 * Olay kurulum sırasında önceden duyurulur ve tahmine dahildir; oyuncu karşı önlemini kurabilir.
 * Etkiler SİMÜLASYON varsayımıdır.
 */
import { mAll } from "@/i18n/core";
import { LEVEL_EVENTS, type LevelEventId } from "./tools/events";

/** Genel olaylar: etkileri eventEffect içinde. Bölüme özel olanların etkisi bölümün yük modelindedir. */
export type CoreEventId = "campaign" | "bots" | "coldCache" | "serverCrash" | "hotKey" | "gcPause" | "dbBackup" | "noisyNeighbor" | "regionLag";
export type EventId = CoreEventId | LevelEventId;

export type GameEvent = {
  id: EventId;
  icon: string;
  title: string;
  /** Konu başlığı (kısa etiket). */
  topic: string;
  effect: string;
  counter: string;
};

const CORE_EVENTS: Record<CoreEventId, GameEvent> = mAll<Record<CoreEventId, GameEvent>>({
  campaign: {
    id: "campaign", icon: "✎", title: "Kampanya günü", topic: "Yazma yükü",
    effect: "Kampanya çok sayıda yeni kayıt getiriyor: yazmaların payı 10 puan artar.",
    counter: "Veritabanında yazmalara yetecek kapasite bırakın; önbellek yazmalara yardım etmez.",
  },
  bots: {
    id: "bots", icon: "⚑", title: "Bot taraması", topic: "Güvenlik",
    effect: "Tarayıcı botları tepe trafiğe +%35 ek yük bindirir.",
    counter: "Girişe bot süzen bir parça koyun; botların ne kadarını kestiği katalogda yazar.",
  },
  coldCache: {
    id: "coldCache", icon: "❄", title: "Deploy sonrası soğuk önbellek", topic: "Önbellek",
    effect: "Yeni sürüm önbelleği boşalttı: önbellek isabeti bu dalga 25 puan düşer.",
    counter: "Önbellek ısıtma kartı etkiyi siler; güçlü veritabanı ıskaları karşılar.",
  },
  serverCrash: {
    id: "serverCrash", icon: "⚠", title: "Sunucu arızası", topic: "Dayanıklılık",
    effect: "Tahtaya ilk kurduğunuz uygulama sunucusu dalga boyunca çöker; yükünü diğerleri taşır.",
    counter: "Yük dengeleyicinin arkasında yedek sunucu bulundurun; biri çökünce kalanlar bütün yükü taşıyabilmeli. Tek sunucuyla bütün istekler düşer.",
  },
  hotKey: {
    id: "hotKey", icon: "♨", title: "Herkes aynı kaydı istiyor", topic: "Veri erişimi",
    effect: "Tek bir kayıt milyonlarca kez okunuyor. Önbelleğe bağlı sunucularda isabet 15 puan artar; önbellek yoksa veritabanının okuma kapasitesi %15 düşer.",
    counter: "Tüm sunucuları önbelleğe bağlayın. Kaydı önbellekten başka bir parça tutuyorsa orada boş kapasite bırakın.",
  },
  gcPause: {
    id: "gcPause", icon: "⧗", title: "Çöp toplama duraklaması", topic: "Çalışma zamanı",
    effect: "Bellek baskısı: Node.js ve Java sunucularının kapasitesi %25 düşer, taban gecikmesi 40 ms artar.",
    counter: "Bu duraklamadan etkilenmeyen bir sunucu türü seçin ya da yedek kapasite ekleyin; hangisinin etkilendiği katalogda yazar.",
  },
  dbBackup: {
    id: "dbBackup", icon: "⛁", title: "Veritabanı yedeği", topic: "Operasyon",
    effect: "Yedekleme işi diski meşgul eder: veritabanı okuma ve yazma kapasitesi %25 düşer.",
    counter: "Veritabanında yedek sürerken de yetecek boş yer bırakın. Önbellek, okuma replikası ve sorgu optimizasyonu kartı yer açar; biri yetmezse ikincisini ekleyin.",
  },
  noisyNeighbor: {
    id: "noisyNeighbor", icon: "≋", title: "Gürültülü komşu", topic: "Altyapı",
    effect: "Paylaşımlı donanımdaki başka bir iş CPU'yu tüketiyor: tüm uygulama sunucularının kapasitesi %15 düşer.",
    counter: "Sunucu sayısını artırın ya da uygulama profili kartıyla kapasite kazanın.",
  },
  regionLag: {
    id: "regionLag", icon: "◎", title: "Bölgeler arası ağ gecikmesi", topic: "Ağ",
    effect: "Kullanıcıların bir kısmı uzak bölgeden geliyor: CDN'in yanıtlamadığı her isteğe +60 ms eklenir.",
    counter: "Parçaları fazla doldurmayın; dolu parça isteği bekletir. Go sunucular da süreyi kısaltır.",
  },
});

export const EVENTS: Record<EventId, GameEvent> = { ...CORE_EVENTS, ...LEVEL_EVENTS };

/** Olay etkisinin simülasyona girdisi. */
export type EventEffect = {
  readShareDelta: number;
  botExtra: number;
  cacheHitDelta: number;
  crashFirstApp: boolean;
  hotKey: boolean;
  /** Node.js kapasite çarpanı ve ek taban gecikmesi. */
  nodeCapMult: number;
  nodeExtraMs: number;
  /** Tüm uygulama sunucularına kapasite çarpanı. */
  appCapMult: number;
  /** Veritabanı kapasite çarpanı. */
  dbCapMult: number;
  /** Her isteğe eklenen sabit gecikme. */
  extraMs: number;
};

export function eventEffect(id: EventId | undefined): EventEffect {
  const e: EventEffect = { readShareDelta: 0, botExtra: 0, cacheHitDelta: 0, crashFirstApp: false, hotKey: false, nodeCapMult: 1, nodeExtraMs: 0, appCapMult: 1, dbCapMult: 1, extraMs: 0 };
  if (id === "campaign") e.readShareDelta = -0.1;
  if (id === "bots") {
    e.botExtra = 0.35;
  }
  if (id === "coldCache") e.cacheHitDelta = -0.25;
  if (id === "serverCrash") e.crashFirstApp = true;
  if (id === "hotKey") e.hotKey = true;
  if (id === "gcPause") {
    e.nodeCapMult = 0.75;
    e.nodeExtraMs = 40;
  }
  if (id === "dbBackup") e.dbCapMult = 0.75;
  if (id === "noisyNeighbor") e.appCapMult = 0.85;
  if (id === "regionLag") e.extraMs = 60;
  return e;
}
