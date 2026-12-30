/** Öğretici bölümün adımları. Etkin adım, koşunun durumundan türetilir; böylece geri alınan bir hamle adımı da geri alır. */
import { mAll } from "@/i18n/core";
import { analyze, CLIENT_ID, type Board } from "./board";
import { roleOf, SPECS, type Role } from "./components";
import { scenarioOf, type Run } from "./run";
import { catalogOf, TUTORIAL } from "./scenario";
import type { Line } from "./story";
import { forecast, outlookOf } from "./simulation";

export type TutorialStep = Line & {
  id: string;
  /** Koşuya bakarak adımın bittiğini söyler. Yoksa adım "Anladım" düğmesiyle geçilir. */
  done?: (run: Run) => boolean;
};

/** Duruma göre adımın metninin yerine geçen ipuçları. */
export const TUTORIAL_HINTS = mAll({
  money: { text: "Para yetmedi. Gereksiz bir bileşeni seçip sat: bu turda aldıkların tam iade edilir. Pişmanlık burada bedava.", mood: "worried", pose: "shrug", target: "board" },
  halfPath: { text: "Yol yarım kaldı: zincirin ucundaki bileşeni seç ve onu sunucuya bağla.", mood: "idea", target: "board" },
  red: { text: "Bir şey ters. Üstteki çubuktaki kırmızı yazı ne olduğunu söylüyor; onu gider, gerekirse fazlalığı sat.", mood: "worried", target: "wavePanel" },
  buyServer: { text: "Sunucu kalmadı. Katalogdan bir uygulama sunucusu al; istekleri boşluk karşılayamıyor.", mood: "worried", target: "catalog" },
  buyDb: { text: "Veritabanı kalmadı. Katalogdan bir tane al; SQLite en ucuzu.", mood: "worried", target: "catalog" },
  buyLb: { text: "Tek sunucu bu kalabalığa yetmiyor. Katalogdan Nginx al: yükü sunuculara paylaştıran sabırlı bir kapıcı.", mood: "idea", target: "catalog" },
  secondServer: { text: "Şimdi bir sunucu daha al, Python en ucuzu. İki kişi taşırsa kimsenin beli kırılmaz.", mood: "idea", target: "catalog" },
  unlink: { text: "Araya yük dengeleyici girecek. İstemci'yi seç ve sunucuya giden çizgideki × ile bağlantıyı kaldır.", mood: "idea", target: "board" },
  linkLb: { text: "Şimdi girişi bağla: İstemci'den yük dengeleyiciye bir bağlantı çek.", mood: "idea", target: "board" },
  lbServers: { text: "Yük dengeleyiciden her sunucuya bağlantı çek. Bağlanmayan sunucu yalnızca pahalı bir süstür.", mood: "idea", target: "board" },
  serverDb: { text: "Veritabanı bağlantısı olmayan sunucu var. Onu da aynı veritabanına bağla; yoksa boş boş bakar.", mood: "idea", target: "board" },
  buyCache: { text: "Darboğaz veritabanı. Memcached ya da Redis al: sık okunanı aklında tutar, veritabanı nefes alır.", mood: "idea", target: "catalog" },
  linkCache: { text: "Önbellek süs olarak çalışmaz: her sunucudan ona bir bağlantı çek.", mood: "idea", target: "board" },
  grow: { text: "Tahmin hâlâ kırmızı. Darboğazı büyüt: bir sunucu daha ya da önbellek. İşe yaramayanı satabilirsin.", mood: "worried", target: "wavePanel" },
  close: { text: "Kıl payı! Yük biraz fazla gelirse dalga gider. Darboğazı biraz daha büyüt: bir sunucu daha ya da önbellek.", mood: "worried", target: "wavePanel" },
} as const satisfies Record<string, Line>);

const ofRole = (b: Board, ...roles: Role[]) => b.nodes.filter((n) => roles.includes(roleOf(n.kind)));
const cheapest = (role: Role) => Math.min(...catalogOf(TUTORIAL).filter((k) => roleOf(k) === role).map((k) => SPECS[k].cost));
/** Satın alma ipucu: para yetmiyorsa önce satışı anlatır. */
const buy = (run: Run, role: Role, hint: Line | null): Line | null => (run.budget < cheapest(role) ? TUTORIAL_HINTS.money : hint);

/** Sıradaki dalga bu tahtayla geçiliyor mu? Kıl payı yetmez: panel yeşil olmalı. */
function ready(run: Run): boolean {
  const sc = scenarioOf(run);
  const f = forecast(run.board, sc.waves[run.waveIndex], run.mods, sc.latencyGoalMs);
  return !!f && outlookOf(f) === "wins";
}

/** Yük dengeleyicinin eksik kablosu; hepsi tamamsa null. */
function lbWiring(b: Board): Line | null {
  const { edge } = analyze(b);
  const lbs = ofRole(b, "lb").map((n) => n.id);
  const front = edge?.id ?? CLIENT_ID;
  const out = b.links.find((l) => l.from === front);
  if (!out) return TUTORIAL_HINTS.linkLb;
  if (!lbs.includes(out.to)) return TUTORIAL_HINTS.unlink;
  const apps = ofRole(b, "app");
  if (apps.some((a) => !b.links.some((l) => l.from === out.to && l.to === a.id))) return TUTORIAL_HINTS.lbServers;
  return null;
}
const lacksDb = (b: Board) => ofRole(b, "app").some((a) => !b.links.some((l) => l.from === a.id && ofRole(b, "db").some((d) => d.id === l.to)));

/** İkinci dalgaya hazırlık: tahtaya ve darboğaza bakıp sıradaki somut hamleyi söyler. */
function prepareHint(run: Run): Line | null {
  const b = run.board;
  const apps = ofRole(b, "app");
  const hasLb = ofRole(b, "lb").length > 0;
  if (!apps.length) return buy(run, "app", TUTORIAL_HINTS.buyServer);
  if (!ofRole(b, "db").length) return buy(run, "db", TUTORIAL_HINTS.buyDb);
  const sc = scenarioOf(run);
  const f = forecast(b, sc.waves[run.waveIndex], run.mods, sc.latencyGoalMs);
  if (!f) {
    const wire = hasLb ? lbWiring(b) : null;
    if (wire) return wire;
    if (!b.links.some((l) => l.from === CLIENT_ID)) return TUTORIAL_HINTS.halfPath;
    return lacksDb(b) ? TUTORIAL_HINTS.serverDb : TUTORIAL_HINTS.red;
  }
  const worst = b.nodes.find((n) => n.id === f.bottleneck.id)!;
  if (["db", "replica", "cache"].includes(roleOf(worst.kind))) {
    const caches = ofRole(b, "cache");
    if (!caches.length) return buy(run, "cache", TUTORIAL_HINTS.buyCache);
    const topo = analyze(b);
    if (topo.apps.some((a) => !topo.cacheOf.has(a.id))) return TUTORIAL_HINTS.linkCache;
  } else {
    if (!hasLb) return buy(run, "lb", TUTORIAL_HINTS.buyLb);
    if (apps.length < 2) return buy(run, "app", TUTORIAL_HINTS.secondServer);
    const wire = lbWiring(b) ?? (lacksDb(b) ? TUTORIAL_HINTS.serverDb : null);
    if (wire) return wire;
  }
  return buy(run, "cache", f.close ? TUTORIAL_HINTS.close : TUTORIAL_HINTS.grow);
}

type Def = TutorialStep & {
  /** Adımın ait olduğu dalga: o dalga geride kaldıysa adım bitmiş sayılır. */
  wave: number;
  /** Duruma özel metin; null ise adımın kendi metni gösterilir. */
  hint?: (run: Run) => Line | null;
};

const TEXTS = mAll({
  server: "Trafiği biri karşılamalı: katalogdan bir uygulama sunucusu al. Python en ucuzu, Node.js biraz daha güçlü; ikisi de iş görür.",
  db: "Sunucunun hafızası balık kadar. Bir veritabanı al, veriler kalıcı olsun. SQLite ucuz, ilk güne yeter.",
  client: "İstekler içeri girsin: İstemci'nin sağındaki ● noktayı sunucuya sürükle. Ya da İstemci'yi seçip \"Buradan bağla\"yı kullan.",
  link: "Aynı yöntemle sunucuyu veritabanına bağla. Sunucu soruyu soran, veritabanı cevabı bilen taraf.",
  forecast: "Başlatmadan bak: bu çubukta gelen istek, tahmini gecikme ve düşecekler yazar. Sorun çıkacaksa önce burada görünür.",
  start: "Her şey bağlı. \"Dalgayı başlat\"a bas. Gerçek hayatta bu düğmenin adı cuma akşamı deploy'udur.",
  card: "Hak ettin: üç karttan birini seç. Sistemini en çok rahatlatanı al. Yanlış seçim seni bitirmez, söz.",
  look: "Şimdi trafik katlanıyor, önbellek de soğuk. Darboğaza bak: en dolu bileşen ilk kırılacak olandır.",
  prepare: "Tahmin kırmızı. Darboğazdaki bileşene yardım getir, gecikme ve düşen istek yeşile dönsün.",
  finish: "Tahmin yeşil. Son dalgayı başlat; ben kahvemi iki elle tutuyorum.",
});

const never = () => false;
const STEPS: readonly Def[] = [
  { id: "server", wave: 0, text: TEXTS.server, mood: "happy", target: "catalog", done: (r) => ofRole(r.board, "app").length > 0, hint: (r) => buy(r, "app", null) },
  { id: "db", wave: 0, text: TEXTS.db, mood: "neutral", target: "catalog", done: (r) => ofRole(r.board, "db").length > 0, hint: (r) => buy(r, "db", null) },
  { id: "client", wave: 0, text: TEXTS.client, mood: "idea", target: "board", done: (r) => analyze(r.board).apps.length > 0, hint: (r) => (r.board.links.some((l) => l.from === CLIENT_ID) ? TUTORIAL_HINTS.halfPath : null) },
  {
    id: "link", wave: 0, text: TEXTS.link, mood: "idea", target: "board",
    done: (r) => analyze(r.board).valid,
    hint: (r) => {
      const topo = analyze(r.board);
      return topo.apps.every((a) => r.board.links.some((l) => l.from === a.id && ofRole(r.board, "db").some((d) => d.id === l.to))) ? TUTORIAL_HINTS.red : null;
    },
  },
  { id: "forecast", wave: 0, text: TEXTS.forecast, mood: "neutral", target: "wavePanel" },
  { id: "start", wave: 0, text: TEXTS.start, mood: "happy", target: "start", done: never },
  /* Kart adımı yalnız kart aşamasında gösterilir. */
  { id: "card", wave: 0, text: TEXTS.card, mood: "happy", done: never },
  { id: "look", wave: 1, text: TEXTS.look, mood: "worried", pose: "think", target: "wavePanel" },
  { id: "prepare", wave: 1, text: TEXTS.prepare, mood: "worried", target: "wavePanel", done: ready, hint: prepareHint },
  { id: "finish", wave: 1, text: TEXTS.finish, mood: "happy", pose: "coffee", target: "start", done: never },
];

export const TUTORIAL_STEPS: readonly TutorialStep[] = STEPS;

/** Sıradaki adım; `acked`, "Anladım" denmiş adımların kimlikleri. Hepsi bittiyse null. */
export function currentStep(run: Run, acked: readonly string[]): { step: TutorialStep; index: number } | null {
  if (run.phase !== "build" && run.phase !== "cards") return null;
  const index =
    run.phase === "cards"
      ? STEPS.findIndex((s) => s.id === "card")
      : STEPS.findIndex((s) => run.waveIndex <= s.wave && s.id !== "card" && !(s.done ? s.done(run) : acked.includes(s.id)));
  if (index < 0) return null;
  const def = STEPS[index];
  return { step: { ...def, ...def.hint?.(run) }, index };
}
