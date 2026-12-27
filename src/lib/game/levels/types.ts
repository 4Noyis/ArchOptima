/**
 * Bölüm sözleşmesi. Her bölüm kendi dosyalarında yaşar, ortak dosyalara dokunmaz:
 *   data/<id>.ts                 sayılar, dalgalar, mağaza, yük modeli (tasarım belgesinden üretildi)
 *   <id>.ts                      Türkçe metinler, sorular, kartlar, ayar, hedefler (LevelDef)
 *   src/i18n/en/levels/<id>.json İngilizce metinler
 *   tests/arena/<id>.test.ts     bölüme özel sınamalar
 * `level` null olduğu sürece bölüm oyunda görünmez (ya da eski hali oynanır).
 * Sembollerin anlamı: docs/arena/README.md → "How the numbers work".
 */
import type { ComponentKind } from "../components";
import type { EventId } from "../events";
import type { Tier, Wave } from "../scenario";
import type { WaveResult } from "../simulation";
import type { Quiz, Story } from "../story";

export type Track = "foundations" | "messaging" | "media" | "data" | "money" | "infra" | "location";
export type Build = Partial<Record<ComponentKind, number>>;

/** Yük modelinin okuyabildikleri. Hızlar saniyede. */
export type Sym = {
  /** Dalga sırası, 1'den başlar. */
  wave: number;
  event?: EventId;
  /** Tepedeki kullanıcı isteği. */
  U: number;
  /** Süzgeçlerden geçen bot yükü. */
  B: number;
  /** U + B: sunuculara varan. */
  P: number;
  /** Kullanıcılar + tüm botlar: ilk parçaya çarpan. */
  RAW: number;
  /** Okuma ve yazma payı (r + w = 1). */
  r: number;
  w: number;
  /** Olaydan sonraki önbellek isabeti; bağlı önbellek yoksa 0. */
  hit: number;
  /** Tahtada CDN varsa edgeShare × cacheHit, yoksa 0. */
  edge: number;
  /** Trafiğe bağlı parça sayısı. Bu dalgada arızalanan da sayılır: "iki kodlayıcı" kuralı biri çökünce de sağlanır. */
  n: (kind: ComponentKind) => number;
  /** Dalganın ek değeri (Wave.x); yoksa 0. */
  x: (key: string) => number;
  /** Dalgadan sonra da sürebilen iş: hız × 10 ÷ (10 + drainSeconds). */
  job: (perSecond: number) => number;
  /** Seçili ayarın kimliği (Dial.options[].id). Ayarı olmayan bölümde "". */
  dial: string;
  /** Bu bölüm kartı alındı mı? */
  card: (id: string) => boolean;
};

export type Model = {
  /** Uygulama sunucularının toplam yükü. Alan hiç yoksa bölümde uygulama sunucusu aranmaz. */
  app?: number;
  /** Veritabanının yükü; alan hiç yoksa bölümde veritabanı aranmaz. Eşitleyiciyle birlikte duran iki veritabanının her birine bu yük biner. */
  db?: { reads: number; writes: number };
  /** Diğer parçaların toplam yükü; aynı türden parçalar eşit paylaşır. Burada olmayan yük dengeleyici ve kenar RAW taşır, ötekiler yüksüzdür. */
  parts: Partial<Record<ComponentKind, number>>;
  /** Kullanıcının beklediği yol: parça ve isteklerin oradan geçen payı. Burada olmayan parça gecikmeye eklenmez (arka plan işi). */
  path: readonly (readonly [ComponentKind | "app" | "db", number])[];
  extraMs?: number;
};

export type LevelWave = Pick<Wave, "requests" | "readShare" | "spike" | "reward" | "x" | "down" | "dbDown" | "struck"> & { event: EventId };
/** `wave` 0 ise her dalgada, değilse yalnız o dalgada aranır. Sağlanmazsa dalga kaybedilir. */
export type Rule = { wave: number; ok: (s: Sym) => boolean };

export type LevelData = {
  number: number;
  tier: Tier;
  stars: number;
  track: Track;
  budget: number;
  latencyGoalMs: number;
  cacheHit: number;
  drainSeconds: number;
  edgeShare: number;
  /** Önbellek veritabanı okumalarını bu bölümde model içinde hesaplar; genel isabet kuralları uygulanmaz. */
  noCacheModel?: boolean;
  /** Veritabanı yükünün çarpanı. */
  dbFactor?: number;
  /** Veritabanı parçaları tek bir halka oluşturur: kapasiteleri toplanır. */
  dbRing?: boolean;
  /** Tahtada bu parça varken her dalga sonunda kesilen ücret. */
  bill?: { kind: ComponentKind; perWave: number | ((s: Sym) => number) };
  /** Oyun başında tahtada duran, parası istenmeyen parçalar. */
  prebuilt?: Build;
  catalog: readonly ComponentKind[];
  /** Mağazadaki tuzaklar (catalog içinde de vardır). */
  traps: readonly ComponentKind[];
  dbKinds: readonly ComponentKind[];
  waves: readonly LevelWave[];
  model: (s: Sym) => Model;
  rules: readonly Rule[];
};

/** Bütünlük sayacı: düşen isteğin yanındaki ikinci sayaç. Sağlanmayan kural hangi türden zarar verir? */
export type Damage = "lost" | "duplicate" | "wrong" | "late" | "unsafe" | "down";
/** data.rules ile aynı sırada. `why`: dalga kaybedilince gösterilen neden; `hint`: kurarken gösterilen eksik. */
export type RuleText = { why: string; hint: string; damage: Damage };

/** Ayar: bir parçada, bedava, üç seçenekli. Etkisi data modelinde ve kurallarında `s.dial` ile okunur. */
export type Dial = {
  /** Ayarın durduğu parça; tahtada yoksa ayar kilitlidir. Aynı işi gören birkaç tür satılıyorsa hepsi yazılır: ["postgres", "mysql"]. */
  on: ComponentKind | readonly ComponentKind[];
  title: string;
  options: readonly [DialOption, DialOption, DialOption];
  /** Başlangıçta seçili olan (en iyisi olmamalı). */
  initial: string;
};
export type DialOption = { id: string; label: string; effect: string; /** Bu seçenekte parça iş görmez: tahtada ve panelde “çalışıyor” yerine “kapalı” yazar. */ off?: true };

/** Bölüm kartı: genel kartların yanında sunulur. Etkisi modelde `s.card(id)` ile okunur ya da `grant` ile hemen verilir. */
export type LevelCard = {
  id: string;
  icon: string;
  category: "Ekonomi" | "Kapasite" | "Veri" | "Önbellek" | "Ağ";
  title: string;
  benefit: string;
  tradeoff: string;
  prerequisite: string;
  /** Kartın sunulması için tahtada bulunması gereken parçalardan en az biri. */
  needs?: readonly ComponentKind[];
  /** `server`: "Hibe sunucu" ile aynı kural (giftServer): satın alınan en güçlü sunucunun türünde bir sunucu. Bölüm Node.js satmalı; "Hibe sunucu" o bölümde sunulmaz. */
  grant?: { budget?: number; part?: ComponentKind; server?: true };
  /** Önbellek isabetine eklenen pay: 0.05 = 5 puan. Ekranda yazan isabet de artar. */
  cacheHit?: number;
};

/** Koşu bitince yıldızları hesaplamak için. */
export type RunFacts = {
  spent: number;
  history: readonly WaveResult[];
  /** Doğru cevaplanan dalga arası soru sayısı. */
  rightAnswers: number;
  cards: readonly string[];
  dial: string;
  /** Son tahtada çalışan parça sayısı. Bağlanmamış parça sayılmaz. */
  n: (kind: ComponentKind) => number;
};
/** Birinci yıldız: bölümü kazanmak. İkincisi: en çok `spent` harcamak. Üçüncüsü bölüme özel. */
export type Stars = { spent: number; third: { text: string; ok: (f: RunFacts) => boolean } };

/** Bağlantı izni: rol kurallarına (levels/links.ts) ek olarak bu bölümde çizilebilen bağlantı. Tek hedef sınırına da takılmaz. */
export type Wire = readonly [from: ComponentKind, to: ComponentKind];

export type LevelDef = {
  id: string;
  data: LevelData;
  title: string;
  blurb: string;
  focus: string;
  /** Dalga adları, data.waves ile aynı sırada. */
  waves: readonly string[];
  rules: readonly RuleText[];
  story: Story;
  /** Bölüm kazanılınca sorulan, ödülsüz kapanış sorusu. */
  debrief?: Quiz;
  dial?: Dial;
  cards: readonly LevelCard[];
  stars: Stars;
  wires?: readonly Wire[];
  /**
   * Parça yalnız sayılan türlerden birine bağlıyken çalışır; değilse boşta kalır (kural sağlamaz) ve oyuncuya ne bağlayacağı söylenir.
   *   { "worker-mail": ["rabbitmq"], keepalived: ["haproxy"] }
   * Yük taşıyan parçaya bağlantı o türden GELMELİDİR; yük taşımayan yardımcıda (isHelper) yön önemsizdir.
   * Denetim kapılarının sırası da böyle yazılır: her kapı, kendisinden hemen önce durabilenleri sayar, ilk sırada durabilen "client"i de.
   *   { sast: ["client", "secret-scan"], sca: ["client", "secret-scan", "sast"] }
   */
  worksWith?: Partial<Record<ComponentKind, readonly ComponentKind[]>>;
  /**
   * Parça yalnız işini sayılan türlerden birine verebiliyorsa çalışır: ondan o türe bağlantı çıkmalı, o parça da işini verebiliyor olmalıdır.
   *   { rabbitmq: ["worker-push", "worker-mail"], collector: ["kafka", "influxdb"], kafka: ["influxdb"] }
   * İşini veremeyen kuyruk dalgayı başlatmaz; öteki parçalar boşta kalır (kural sağlamaz). İkisinde de oyuncuya ne bağlayacağı söylenir.
   * Yük taşımayan yardımcıda (isHelper) yön önemsizdir.
   */
  feeds?: Partial<Record<ComponentKind, readonly ComponentKind[]>>;
};
