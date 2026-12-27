/**
 * Bölüm simülasyonu: yükler, bölümün modelinden (data/<id>.ts) gelir; burada tahtadaki parçalara paylaştırılır.
 * Klasik bölümlerin formülleri simulation.ts içindedir; iki motor aynı sonucu (WaveResult) döndürür.
 * Formüller docs/arena/README.md → "How the numbers work" ile aynıdır ve OYUN FORMÜLÜDÜR, ölçüm değildir.
 */
import type { T } from "@/i18n/core";
import { CLIENT_ID, label, type Board, type GNode, type Topology } from "../board";
import { REPLICA_SHARE, roleOf, SPECS, type ComponentKind, type Role } from "../components";
import { eventEffect } from "../events";
import type { Wave } from "../scenario";
import { cacheHitOf, edgeHitOf, peakRate, queue, r1, type Mods, type NodeLoad, type SimOptions, type WaveResult } from "../simulation";
import { dialParts } from "./dial";
import { isHelper, usesOf } from "./links";
import type { LevelDef, Sym } from "./types";

const clamp = (x: number, max: number) => Math.min(max, Math.max(0, x));
const sum = (xs: readonly number[]) => xs.reduce((s, x) => s + x, 0);

/** Dalganın sırası (1'den başlar). Dalga nesnesi kopyalanmış olabilir; bölümde aynı olay ve istek sayısı iki kez geçmez. */
export function waveNumber({ data }: LevelDef, wave: Pick<Wave, "event" | "requests">): number {
  const at = data.waves.findIndex((w) => w.event === wave.event && w.requests === wave.requests);
  return (at < 0 ? data.waves.findIndex((w) => w.event === wave.event) : at) + 1 || 1;
}

const unitOf = (role: Role, t: T) =>
  role === "queue" ? t("mesaj/sn") : role === "worker" ? t("iş/sn") : role === "cache" || role === "store" ? t("işlem/sn") : role === "db" ? t("sorgu/sn") : role === "replica" ? t("okuma/sn") : t("istek/sn");

/** Hedefi parçalar değil ayar aştırıyorsa: seçili seçenek (çevrilmiş adıyla) ve yanıta eklediği bekleme. */
type Held = { option: string; ms: number };
type LevelResult = WaveResult & { held?: Held };
/** Sonucun gecikmesinden sorumlu ayar; sorumlu bir parçaysa ya da gecikme tutuyorsa yoktur. */
export const heldOf = (r: WaveResult): Held | undefined => (r as LevelResult).held;

export function simulateLevel(level: LevelDef, board: Board, topo: Topology, wave: Wave, seed: number, mods: Mods, opts: SimOptions, t: T): LevelResult {
  const { data } = level;
  const goal = opts.latencyGoalMs ?? data.latencyGoalMs;
  const ev = eventEffect(wave.event);
  const number = waveNumber(level, wave);
  /** Trafiğe bağlı parçalar, kuruluş sırasıyla. */
  const live = board.nodes.filter((n) => topo.active.has(n.id) && n.id !== CLIENT_ID);
  const of = (kind: ComponentKind) => live.filter((n) => n.kind === kind);
  const mains = live.filter((n) => data.dbKinds.includes(n.kind));

  // Arızalar: her türün ilk kurulanı düşer. Eski sistem kapanınca oyunun başında hazır duran sunucu ve veritabanı türleri gider.
  const down = new Set<string>();
  const drop = (nodes: GNode[], count = nodes.length) => nodes.slice(0, count).forEach((n) => down.add(n.id));
  if (ev.crashFirstApp) drop(topo.apps, 1);
  if (wave.event === "legacyOff") drop([...topo.apps, ...mains].filter((n) => data.prebuilt?.[n.kind]));
  for (const [kind, count] of Object.entries(wave.down ?? {}) as [ComponentKind, number][]) drop(of(kind), count);
  if (wave.dbDown) drop(mains, wave.dbDown);
  const up = (nodes: GNode[]) => nodes.filter((n) => !down.has(n.id));
  const apps = up(topo.apps);

  // Önbellek: isabet, önbelleğe bağlı sunucuların payı kadardır (uygulaması olmayan bölümde bağlı önbelleğin tamamı).
  const cold = ev.cacheHitDelta < 0 && !mods.warm ? ev.cacheHitDelta : 0;
  const hitOf = (kind: ComponentKind) => clamp(cacheHitOf(kind, mods) + cold + (ev.hotKey ? 0.15 : 0), 0.95);
  const readers = usesOf(level).app ? apps.map((a) => topo.cacheOf.get(a.id)) : [live.find((n) => roleOf(n.kind) === "cache")];
  const cached = data.noCacheModel ? 1 : readers.filter(Boolean).length / Math.max(readers.length, 1);
  const hit = data.noCacheModel ? hitOf("redis") : sum(readers.map((c) => (c ? hitOf(c.kind) : 0))) / Math.max(readers.length, 1);

  const U = peakRate(wave, seed, opts.exact);
  const bots = U * ev.botExtra;
  const B = [...new Set(live.map((n) => n.kind))].reduce((rate, kind) => rate * (1 - (SPECS[kind].botFilter ?? 0)), bots);
  const r = clamp(wave.readShare + ev.readShareDelta, 1);
  const s: Sym = {
    wave: number, event: wave.event, U, B, P: U + B, RAW: U + bots, r, w: 1 - r, hit,
    edge: of("cdn").length ? edgeHitOf("cdn", mods) : 0,
    n: (kind) => of(kind).length,
    x: (key) => wave.x?.[key] ?? 0,
    job: (perSecond) => (perSecond * 10) / (10 + data.drainSeconds),
    dial: mods.dial ?? "",
    card: (id) => !!mods.cards?.includes(id),
  };
  const model = data.model(s);

  const loads: Record<string, NodeLoad> = {
    [CLIENT_ID]: { load: r1(s.RAW), capacity: Infinity, util: 0, unit: t("istek/sn"), note: bots ? t("{users} kullanıcı + {bots} bot", { users: r1(U), bots: r1(bots) }) : t("Dalganın tepe hızı") },
  };
  /** Yük taşıması gerekirken tamamı arızalı olan parçalar. */
  const dead: GNode[] = [];
  const carry = (n: GNode, load: number, capacity: number, util: number, note = "") => {
    loads[n.id] = { load: r1(load), capacity: r1(capacity), util, unit: unitOf(roleOf(n.kind), t), note };
  };

  // Uygulama: her sunucu eşit pay alır; en dolu sunucunun kuyruğu gecikmeyi belirler.
  let appMs = 0;
  if (model.app !== undefined) {
    if (!apps.length) dead.push(...topo.apps);
    const share = model.app / Math.max(apps.length, 1);
    let wait = 0;
    for (const a of apps) {
      const spec = SPECS[a.kind];
      const capacity = (spec.capacity! + mods.appBonus) * ev.appCapMult * (spec.gc ? ev.nodeCapMult : 1);
      const cache = topo.cacheOf.get(a.id);
      carry(a, share, capacity, share / capacity, cache && usesOf(level).hit ? t("okumalarda önce {name}", { name: label(board, cache.id, t) }) : "");
      wait = Math.max(wait, queue(share / capacity, spec.serviceMs!));
    }
    // Çöp toplama duraklaması, etkilenen sunucuların payı kadar eklenir.
    appMs = sum(apps.map((a) => SPECS[a.kind].baseMs!)) / Math.max(apps.length, 1) + wait;
  }

  // Veritabanı: halkada düğümlerin kapasitesi toplanır; okuma kopyaları yalnız okuma kapasitesi ekler.
  let dbMs = 0;
  const demand = { reads: (model.db?.reads ?? 0) * (data.dbFactor ?? 1), writes: (model.db?.writes ?? 0) * (data.dbFactor ?? 1) };
  if (model.db) {
    const working = up(mains).sort((a, b) => data.dbKinds.indexOf(a.kind) - data.dbKinds.indexOf(b.kind));
    if (!working.length) dead.push(...mains);
    const contention = ev.hotKey ? 1 - 0.15 * (1 - cached) : 1;
    working.forEach((n, i) => {
      const spec = SPECS[n.kind];
      const nodes = data.dbRing ? working.length : 1;
      const replicas = topo.replicas.filter((c) => board.links.some((l) => l.from === n.id && l.to === c.id));
      const copyCap = spec.readCapacity! * REPLICA_SHARE * contention * ev.dbCapMult;
      const readCap = (spec.readCapacity! * nodes + mods.dbRead) * contention * ev.dbCapMult + copyCap * replicas.length;
      const writeCap = (spec.writeCapacity! * nodes + mods.dbWrite) * ev.dbCapMult;
      const util = demand.reads / readCap + demand.writes / writeCap;
      const reads = (demand.reads * (readCap - copyCap * replicas.length)) / readCap / nodes;
      const writes = demand.writes / nodes;
      carry(n, reads + writes, (reads + writes) / Math.max(util, 1e-9), util, [t("{reads} okuma / {readCap} + {writes} yazma / {writeCap}", { reads: r1(reads), readCap: r1(readCap / nodes), writes: r1(writes), writeCap: r1(writeCap / nodes) }), replicas.length ? t("{n} replika", { n: replicas.length }) : ""].filter(Boolean).join(" · "));
      for (const c of replicas) carry(c, (demand.reads * copyCap) / readCap, copyCap, demand.reads / readCap, t("{name} kopyası", { name: label(board, n.id, t) }));
      if (i === 0) dbMs = (spec.baseMs ?? 0) + queue(util, spec.serviceMs!);
    });
  }

  // Öteki parçalar: aynı türün yükü çalışanlar arasında eşit bölünür. Modelde adı geçmeyen giriş parçası bütün trafiği taşır.
  const partMs = new Map<ComponentKind, number>();
  for (const kind of new Set(live.map((n) => n.kind))) {
    const nodes = of(kind);
    const role = roleOf(kind);
    if (role === "app" || data.dbKinds.includes(kind) || kind === "replica") continue;
    const working = up(nodes);
    const total = model.parts[kind] ?? (role === "lb" || role === "edge" ? s.RAW : 0);
    if (!working.length && total > 0) dead.push(...nodes);
    const spec = SPECS[kind];
    const capacity = spec.capacity ? spec.capacity + (role === "lb" ? mods.lbBonus : 0) : Infinity;
    const share = total / Math.max(working.length, 1);
    const note = isHelper(kind) ? t("Yük taşımaz; görevi başka") : kind in model.parts || total ? (working.length > 1 ? t("{n} parça yükü eşit paylaşıyor", { n: working.length }) : "") : t("Bu bölümün yükü buradan geçmiyor");
    for (const n of working) carry(n, share, capacity, share / capacity, note);
    partMs.set(kind, Math.max(0, (spec.baseMs ?? 0) - (role === "lb" ? mods.lbMsCut : 0)) + queue(share / capacity, spec.serviceMs ?? 0));
  }
  for (const n of live) if (down.has(n.id)) loads[n.id] = { load: 0, capacity: 0, util: 0, unit: unitOf(roleOf(n.kind), t), note: t("Arızalı: bu dalga trafik almıyor"), down: true };

  // Gecikme: kullanıcının beklediği yol. Yolda adı geçmeyen yük dengeleyici de sunucuların önünde durur.
  const weightOf = (part: string) => model.path.find(([kind]) => kind === part)?.[1];
  const path: (readonly [string, number])[] = [...model.path, ...[...partMs.keys()].filter((k) => roleOf(k) === "lb" && weightOf(k) === undefined).map((k) => [k, weightOf("app") ?? 1] as const)];
  const waiting = path.map(([part, weight]) => weight * (part === "app" ? appMs : part === "db" ? dbMs : (partMs.get(part as ComponentKind) ?? 0)));
  // Bölge gecikmesini yalnız CDN'in yanıtlamadığı istekler görür (klasik motordaki kuralın aynısı). Varnish yolu kısaltmaz.
  const inside = weightOf("cdn") !== undefined && live.some((n) => n.kind === "cdn") ? (weightOf("app") ?? 1) : 1;
  const paused = apps.filter((a) => SPECS[a.kind].gc).length / Math.max(apps.length, 1);
  const latencyMs = dead.length ? 0 : Math.round(sum(waiting) + (model.extraMs ?? 0) + ev.extraMs * inside + ev.nodeExtraMs * paused);

  // Ayarın bekletmesi: en az bekleten seçeneğe göre fazlası. Onsuz hedef tutuyor ve gecikmenin çoğu buysa en dolu parça suçsuzdur.
  const extra = (dial: string) => data.model({ ...s, dial }).extraMs ?? 0;
  const waitMs = level.dial ? extra(s.dial) - Math.min(...level.dial.options.map((o) => extra(o.id))) : 0;
  const option = level.dial?.options.find((o) => o.id === s.dial);
  if (option?.off) for (const n of live) if (dialParts(level.dial!).includes(n.kind) && !loads[n.id].down) loads[n.id] = { ...loads[n.id], off: true };
  const held = option && latencyMs >= goal && latencyMs - waitMs < goal && waitMs > latencyMs / 2 ? { option: t(option.label), ms: Math.round(waitMs) } : undefined;

  const broken = data.rules.flatMap((rule, i) => ((rule.wave === 0 || rule.wave === number) && !rule.ok(s) ? [i] : []));
  const bill = data.bill && of(data.bill.kind).length && number < data.waves.length ? (typeof data.bill.perWave === "number" ? data.bill.perWave : data.bill.perWave(s)) : 0;
  const ranked = Object.entries(loads).filter(([id, l]) => id !== CLIENT_ID && !l.down).sort((x, y) => y[1].util - x[1].util);
  const [fullest, topLoad] = dead.length || !ranked.length ? [dead[0]?.id ?? CLIENT_ID, { util: 0 }] : ranked[0];
  let topId = fullest;
  const served = dead.length ? 0 : Math.min(wave.requests, Math.floor(wave.requests / Math.max(1, topLoad.util)));
  const errors = wave.requests - served;
  const survived = !errors && latencyMs < goal && !broken.length;
  // Yedeği devralan arıza (`struck`): model yedeği zaten hesaba katar, burada yalnız tahtada kimin çalıştığı düzeltilir.
  for (const [kind, by] of Object.entries(wave.struck ?? {}) as [ComponentKind, ComponentKind | null][]) {
    const hit = of(kind).find((n) => !down.has(n.id));
    if (!hit) continue;
    const spare = broken.length || !by ? undefined : of(by).find((n) => n.id !== hit.id); // kural tutmuyorsa yedek devralamamıştır
    const work = loads[hit.id];
    const own = by === kind && spare ? loads[spare.id] : { load: 0, util: 0 };
    if (spare) loads[spare.id] = { ...work, load: r1(work.load + own.load), util: work.util + own.util, note: [t("{name} arızalı, işini bu parça yapıyor", { name: label(board, hit.id, t) }), work.note].filter(Boolean).join(" · ") };
    loads[hit.id] = { load: 0, capacity: 0, util: 0, unit: work.unit, note: t("Arızalı: bu dalga trafik almıyor"), down: true };
    down.add(hit.id);
    if (spare && topId === hit.id) topId = spare.id;
  }
  const name = label(board, topId, t);
  const pct = Math.round(topLoad.util * 100);
  const why = broken.length
    ? broken.map((i) => t(level.rules[i].why)).join(" ")
    : dead.length
      ? roleOf(dead[0].kind) === "app"
        ? t("{name} çöktü ve yerine geçecek başka sunucu yok: tüm istekler düştü. Yük dengeleyici arkasında en az iki sunucu tek arıza noktasını kaldırır.", { name })
        : t("{name} çöktü ve yedeği yok: tüm istekler düştü. Aynı türden ikinci bir parça işi devralır.", { name })
      : errors
        ? t("{name} taşıyabileceğinden fazla yük aldı (%{pct}); kapasiteyi aşan {errors} istek düştü.", { name, pct, errors })
        : held
          ? t("Parçalar yetişti ama “{option}” ayarı her yanıtı {ms} ms bekletti; tahmini gecikme {latency} ms ≥ {goal} ms.", { ...held, latency: latencyMs, goal })
          : !survived
            ? t("Tüm istekler işlendi ama {name} %{pct} dolulukta kuyruk biriktirdi; tahmini gecikme {latency} ms ≥ {goal} ms.", { name, pct, latency: latencyMs, goal })
            : t("Kapasite ve gecikme hedefi karşılandı. En yoğun bileşen: {name} (%{pct}).", { name, pct });
  return {
    requests: wave.requests, peakRate: r1(s.P), served, errors, latencyMs, readDemand: r1(s.P * r), dbReads: r1(demand.reads), writeDemand: r1(s.P * s.w), dbWrites: r1(demand.writes),
    bottleneck: { id: topId, label: name, util: topLoad.util }, loads, survived, why, event: wave.event, botLoad: r1(B), down: [...down], broken, ...(bill ? { bill } : {}), ...(held ? { held } : {}),
  };
}
