/** Yeni araçlar ve olaylar: metinler, sayılar, katalog grupları, simgeler, ayrıntı kartı ve bağlantı türleri. */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { gameLogo, GAME_LOGOS, LINK_KIND, linkKind, linkTraffic, PACKET_PATH, TONE_COLOR, toneOf } from "../../src/components/game/shared";
import { loadText, shopStats, shopSummary } from "../../src/components/game/HoverCard";
import { ROLE_COLOR } from "../../src/components/game/isoModels";
import { en } from "../../src/i18n/en";
import { makeT, tTr } from "../../src/i18n/core";
import type { Board } from "../../src/lib/game/board";
import { hasCapacity, SHOP_GROUPS, SPECS, unitOf, type ComponentKind, type Role } from "../../src/lib/game/components";
import { EVENTS, type EventId } from "../../src/lib/game/events";
import type { LevelData } from "../../src/lib/game/levels/types";
import { catalogOf, SCENARIOS, TUTORIAL } from "../../src/lib/game/scenario";
import { LEVEL_EVENTS } from "../../src/lib/game/tools/events";
import { TOOL_NUMBERS, type ToolKind } from "../../src/lib/game/tools/numbers";

const tEn = makeT(en);
const LANGS = [["tr", tTr], ["en", tEn]] as const;
const TOOLS = Object.keys(TOOL_NUMBERS) as ToolKind[];
const KINDS = Object.keys(SPECS).filter((k) => k !== "client") as ComponentKind[];
const NEW_EVENTS = Object.values(LEVEL_EVENTS);
const TR_LETTER = /[çğışÇĞİŞ]/;
/** Tahtadaki altıgene ve katalog düğmesine sığan en uzun kısa ad. */
const SHORT_MAX = 12;

type Shop = { id: string; kinds: readonly ComponentKind[]; events: EventId[]; hit: number };
const dir = path.join(process.cwd(), "src/lib/game/levels/data");
const designed: Shop[] = await Promise.all(
  fs.readdirSync(dir).filter((f) => f.endsWith(".ts")).map(async (f) => {
    const { data } = (await import(path.join(dir, f))) as { data: LevelData };
    return { id: f.slice(0, -3), kinds: data.catalog, events: data.waves.map((w) => w.event), hit: data.cacheHit };
  }),
);
/** Tasarlanan bütün bölümler ve bugün oynananlar. */
const SHOPS: Shop[] = [...designed, ...[TUTORIAL, ...SCENARIOS].map((s) => ({ id: `${s.id} (oyunda)`, kinds: catalogOf(s), events: s.waves.flatMap((w) => (w.event ? [w.event] : [])), hit: s.cacheHit }))];

describe("araç metinleri", () => {
  it("76 aracın bütün metinleri iki dilde var", () => {
    expect(TOOLS.length).toBe(76);
    const bad = TOOLS.flatMap((k) =>
      (["name", "short", "roleLabel", "summary", "stats"] as const).flatMap((f) => {
        const [tr, eng] = [SPECS[k][f], tEn(SPECS[k][f])];
        const sentence = f === "roleLabel" || f === "summary";
        return tr.trim() && eng.trim() && !TR_LETTER.test(eng) && (!sentence || tr !== eng || tr === "Pub/sub") ? [] : [`${k}.${f}`];
      }),
    );
    expect(bad).toEqual([]);
  });
  it("özet bir ya da iki cümledir ve noktayla biter; kısa tutulur", () => {
    const bad = TOOLS.flatMap((k) => LANGS.filter(([, t]) => {
      const s = t(SPECS[k].summary);
      return !s.endsWith(".") || s.split(/[.?!]”?\s+(?=\p{Lu}|“)/u).length > 2 || s.length > 200;
    }).map(([l]) => `${k} (${l})`));
    expect(bad).toEqual([]);
  });
  it(`kısa ad en çok ${SHORT_MAX} harf`, () => {
    expect(TOOLS.flatMap((k) => LANGS.map(([, t]) => t(SPECS[k].short)).filter((s) => s.length > SHORT_MAX))).toEqual([]);
  });
  it("bir bölümde satılan iki aracın kısa adı aynı değil", () => {
    for (const s of SHOPS) for (const [l, t] of LANGS) expect(new Set(s.kinds.map((k) => t(SPECS[k].short))).size, `${s.id} ${l}`).toBe(s.kinds.length);
  });
  it("değerlerdeki sayılar numbers.ts ile aynı", () => {
    /** Geçiş süresi yazılan parçalar: isteğin yolunda duran, süresi hissedilenler. */
    const showsMs = (k: ToolKind) => ["lb", "gate", "app"].includes(SPECS[k].role) || k === "minio";
    for (const k of TOOLS) {
      const s = SPECS[k];
      // Kong'un tasarımında bot süzgeci yok (istemci başına sınır var); sayısı yazılmaz.
      const expected = s.readCapacity !== undefined ? [s.readCapacity, s.writeCapacity] : s.capacity === undefined ? [] : [s.capacity, ...(showsMs(k) ? [s.baseMs] : []), ...(s.botFilter && k !== "kong" ? [s.botFilter * 100] : [])];
      for (const [l, t] of LANGS) expect((t(s.stats).match(/\d+/g) ?? []).map(Number), `${k} ${l}`).toEqual(expected);
    }
  });
});

describe("olay metinleri", () => {
  it("71 olayın bütün metinleri iki dilde var", () => {
    expect(NEW_EVENTS.length).toBe(71);
    const bad = NEW_EVENTS.flatMap((e) =>
      (["title", "topic", "effect", "counter"] as const).flatMap((f) => {
        const eng = tEn(e[f]);
        return e[f].trim() && eng.trim() && eng !== e[f] && !TR_LETTER.test(eng) && e[f] !== e.id ? [] : [`${e.id}.${f}`];
      }),
    );
    expect(bad).toEqual([]);
  });
  it("etkideki sayılar iki dilde aynı", () => {
    const bad = Object.values(EVENTS).filter((e) => (e.effect.match(/\d+/g) ?? []).sort().join() !== (tEn(e.effect).match(/\d+/g) ?? []).sort().join());
    expect(bad.map((e) => e.id)).toEqual([]);
  });
  it("bir bölümün olayları farklı simge ve başlık taşır; simge tek karakterdir", () => {
    for (const s of SHOPS) {
      const ids = [...new Set(s.events)];
      expect(new Set(ids.map((e) => EVENTS[e].icon)).size, s.id).toBe(ids.length);
      for (const [l, t] of LANGS) expect(new Set(ids.map((e) => t(EVENTS[e].title))).size, `${s.id} ${l}`).toBe(ids.length);
    }
    expect(Object.values(EVENTS).filter((e) => [...e.icon].length !== 1 || e.icon === "•" || /\p{Emoji_Presentation}/u.test(e.icon)).map((e) => e.id)).toEqual([]);
  });
  it("karşı önlem, olayın geçtiği bir bölümde satılmayan aracı adıyla önermez", () => {
    // Marka adları harfi harfine aranır ("Go", "Kafka'da"); diğer adlar büyük-küçük harfe bakmadan.
    const names = KINDS.flatMap((k) => {
      const { name, short } = SPECS[k];
      const brand = tEn(short) === short && short !== "DNS";
      const full = [name, tEn(name)].map((n) => n.replace(/\s*\(.*\)$/, ""));
      return [...(brand ? [{ k, re: new RegExp(`(?<!\\p{L})${short.replace(/\./g, "\\.")}(?!\\p{L})`, "u") }] : []), ...full.map((n) => ({ k, re: new RegExp(`(?<!\\p{L})${n.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")}`, "iu") }))];
    });
    const bad = Object.values(EVENTS).flatMap((e) => {
      const shops = SHOPS.filter((s) => s.events.includes(e.id));
      const text = `${e.counter}\n${tEn(e.counter)}`;
      const named = [...new Set(names.filter((n) => n.re.test(text)).map((n) => n.k))];
      return named.flatMap((k) => shops.filter((s) => !s.kinds.includes(k)).map((s) => `${e.id}: ${k} (${s.id})`));
    });
    expect(bad).toEqual([]);
  });
});

describe("katalog ve görünüş", () => {
  it("her araç tek bir grupta; grup başlıkları iki dilde", () => {
    expect(SHOP_GROUPS.flatMap((g) => g.kinds).sort()).toEqual([...KINDS].sort());
    expect(SHOP_GROUPS.filter((g) => tEn(g.title) === g.title || !g.title).map((g) => g.title)).toEqual([]);
  });
  it("her aracın logosu ya da kısaltması var; markası olan logoyla görünür", () => {
    expect(KINDS.filter((k) => !GAME_LOGOS[k])).toEqual([]);
    expect(TOOLS.filter((k) => (GAME_LOGOS[k]?.kind === "icon") !== (SPECS[k].logo !== ""))).toEqual([]);
    expect(TOOLS.filter((k) => TR_LETTER.test(gameLogo(k, tEn)!.title))).toEqual([]);
  });
  it("bir bölümde iki araç aynı görünmez: biçim, renk ve işaret birlikte ayırır", () => {
    const face = (k: ComponentKind) => {
      const l = GAME_LOGOS[k]!;
      return [SPECS[k].shape, ROLE_COLOR[SPECS[k].role], l.kind === "mono" ? l.text : l.path].join("|");
    };
    for (const s of SHOPS) expect(new Set(s.kinds.map(face)).size, s.id).toBe(s.kinds.length);
  });
  it("rol renkleri birbirinden ve durum renklerinden farklı", () => {
    const colors = Object.values(ROLE_COLOR);
    expect(new Set(colors).size).toBe(colors.length);
    expect(colors.filter((c) => (Object.values(TONE_COLOR) as string[]).includes(c))).toEqual([]);
  });
});

describe("ayrıntı kartı", () => {
  it("hiçbir araçta boş ya da tanımsız değer yok", () => {
    for (const s of SHOPS)
      for (const [l, t] of LANGS)
        for (const k of s.kinds) {
          const chips = shopStats(k, s.hit, t);
          expect(chips.length, `${s.id} ${k} ${l}`).toBeGreaterThan(0);
          expect([...chips, shopSummary(k, s.hit, t)].filter((x) => !x.trim() || /undefined|NaN|Infinity|null|%0\b|\b0%/.test(x)), `${s.id} ${k} ${l}`).toEqual([]);
        }
  });
  it("kapasitesi olmayan araç bunu söyler; yedek ve ikinci ortam söylemez", () => {
    const says = TOOLS.filter((k) => shopStats(k, 0.6, tTr).includes("kapasite sınırı yok"));
    expect(says.sort()).toEqual(TOOLS.filter((k) => !hasCapacity(k) && SPECS[k].role !== "replica" && k !== "green-env" && k !== "region-b").sort());
    expect(says).toContain("etcd");
  });
  it("yük, aracın kendi birimiyle yazılır; kapasitesi olmayan parça yalnız çalıştığını söyler", () => {
    const load = { load: 12, capacity: 20, util: 0.6, unit: "?", note: "" };
    expect(["worker-push", "ws-gateway", "minio", "sast"].map((k) => loadText(k as ToolKind, load, tTr).split(" · ")[0])).toEqual(["12 iş/sn", "12 açık bağlantı", "12 nesne/sn", "12 değişiklik/sn"]);
    expect(loadText("ws-gateway", load, tEn)).toMatch(/^12 open connections · 60%/);
    expect(TOOLS.filter((k) => SPECS[k].capacity !== undefined && (!unitOf(k) || !unitOf(k, tEn)))).toEqual([]);
    // Okuma ve yazma kapasitesi ayrı olan veritabanlarında ve önbellekte birim simülasyondan gelir.
    for (const k of KINDS.filter((x) => SPECS[x].readCapacity !== undefined || SPECS[x].role === "cache")) expect(loadText(k, load, tTr), k).toMatch(/^12 \? · /);
    for (const util of [NaN, 0]) expect(loadText("etcd", { ...load, load: 0, util, unit: "" }, tTr)).toBe("çalışıyor");
    expect(loadText("encoder", { ...load, down: true }, tTr)).toBe("ARIZA · trafik yok");
    expect(toneOf(NaN)).toBe("off");
  });
});

describe("bağlantı türleri", () => {
  const board = (from: ComponentKind[], to: ComponentKind): Board => ({ ...({} as Board), nodes: [...from, to].map((kind, i) => ({ id: `${kind}-${i}`, kind, at: [i, 0] as [number, number], boughtWave: 0, paid: 0 })), links: from.map((k, i) => ({ from: `${k}-${i}`, to: `${to}-${from.length}` })) });
  it("türü hedefin rolü belirler", () => {
    const kinds: [Role, ComponentKind, string][] = [["store", "minio", "store"], ["worker", "encoder", "job"], ["gate", "sast", "job"], ["service", "saga", "http"], ["app", "module-svc", "http"], ["control", "etcd", "http"], ["queue", "rabbitmq", "queue"], ["db", "scylla", "db"], ["replica", "standby", "db"], ["cache", "redis", "cache"]];
    for (const [role, kind, want] of kinds) {
      const b = board(["node"], kind);
      expect([SPECS[kind].role, linkKind(b, b.links[0])]).toEqual([role, want]);
    }
  });
  it("her türün rengi, paket biçimi ve iki dilde adı ayrı", () => {
    const list = Object.values(LINK_KIND);
    expect(list.length).toBeLessThanOrEqual(6);
    for (const f of ["color", "shape", "label"] as const) expect(new Set(list.map((x) => x[f])).size, f).toBe(list.length);
    expect(new Set(list.map((x) => PACKET_PATH[x.shape])).size).toBe(list.length);
    expect(list.filter((x) => tEn(x.label) === x.label || (Object.values(TONE_COLOR) as string[]).includes(x.color))).toEqual([]);
  });
  it("yük göndericiler arasında paylaşılır; ölçülen yükü olmayan parçaya paket gitmez", () => {
    const load = (n: number) => ({ load: n, capacity: 100, util: 0.5, unit: "", note: "" });
    const two = board(["node", "go"], "minio");
    const loads = { "node-0": load(30), "go-1": load(30), "minio-2": load(40) };
    expect(two.links.map((l) => linkTraffic(two, loads, l))).toEqual([20, 20]);
    for (const n of [NaN, Infinity]) expect(linkTraffic(two, { ...loads, "minio-2": load(n) }, two.links[0])).toBe(0);
    expect(linkTraffic(two, { ...loads, "minio-2": { ...load(40), down: true } }, two.links[0])).toBe(0);
  });
});
