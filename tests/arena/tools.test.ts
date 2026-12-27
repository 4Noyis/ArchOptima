/** Yeni araçlar ve olaylar: metinler, sayılar, katalog grupları, simgeler, ayrıntı kartı ve bağlantı türleri. */
import fs from "node:fs";
import path from "node:path";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { gameLogo, GAME_LOGOS, LINK_KIND, linkKind, linkTraffic, PACKET_PATH, TONE_COLOR, toneOf } from "../../src/components/game/shared";
import { hasLimit, HoverCard, loadText, shopStats, shopSummary } from "../../src/components/game/HoverCard";
import { ROLE_COLOR } from "../../src/components/game/isoModels";
import { I18nProvider } from "../../src/i18n/context";
import { en } from "../../src/i18n/en";
import { makeT, tTr } from "../../src/i18n/core";
import { analyze, canConnect, type Board } from "../../src/lib/game/board";
import { hasCapacity, roleOf, SHOP_GROUPS, SPECS, unitOf, type ComponentKind, type Role } from "../../src/lib/game/components";
import { EVENTS, type EventId } from "../../src/lib/game/events";
import { LEVELS } from "../../src/lib/game/levels";
import type { Build, LevelData } from "../../src/lib/game/levels/types";
import { newRun, reduceRun } from "../../src/lib/game/run";
import { catalogOf, SCENARIOS, TUTORIAL } from "../../src/lib/game/scenario";
import { simulate, type NodeLoad } from "../../src/lib/game/simulation";
import { LEVEL_EVENTS } from "../../src/lib/game/tools/events";
import { TOOL_NUMBERS, type ToolKind } from "../../src/lib/game/tools/numbers";
import type { Catalog } from "../../src/lib/schema";
import { boardOf, designOf, finalBuild, forecastOf } from "./kit";

const tEn = makeT(en);
const LANGS = [["tr", tTr], ["en", tEn]] as const;
const TOOLS = Object.keys(TOOL_NUMBERS) as ToolKind[];
const KINDS = Object.keys(SPECS).filter((k) => k !== "client") as ComponentKind[];
const NEW_EVENTS = Object.values(LEVEL_EVENTS);
const TR_LETTER = /[çğışÇĞİŞ]/;
/** Oyunun yazı tipinde (Geist 600) harflerin genişliği, 1000 px boyda; tarayıcıda ölçüldü. Harf çiftlerinin birbirine yaklaşması (kerning) sayılmaz, gerçek ad en çok 1–2 px daha dardır. */
const GLYPH: Record<string, number> = {
  0: 683, 1: 427, 2: 642, 3: 637, 4: 643, 5: 656, 6: 615, 7: 538, 8: 644, 9: 618, " ": 236, "-": 418, ".": 225, "#": 552,
  A: 709, B: 695, C: 724, D: 708, E: 615, F: 600, G: 726, H: 719, I: 290, J: 617, K: 672, L: 586, M: 902, N: 748, O: 763, P: 664, Q: 757, R: 689, S: 668, T: 584, U: 699, V: 709, W: 991, X: 660, Y: 613, Z: 577,
  a: 580, b: 621, c: 580, d: 621, e: 591, f: 429, g: 620, h: 601, i: 269, j: 308, k: 628, l: 297, m: 892, n: 601, o: 603, p: 621, q: 621, r: 409, s: 553, t: 427, u: 597, v: 584, w: 839, x: 628, y: 570, z: 567,
  Ç: 724, Ö: 763, Ü: 699, Ş: 668, İ: 290, ç: 580, ö: 603, ü: 597, ğ: 620, ı: 269, ş: 553,
};
const widthOf = (text: string, size: number, spacing: number) =>
  [...text].reduce((sum, c) => {
    if (GLYPH[c] === undefined) throw new Error(`Ölçülmemiş harf: ${c}`);
    return sum + (GLYPH[c] * size) / 1000 + spacing;
  }, 0);
/** 1280 px genişlikteki pencerede altıgenin yazı alanı (91 px plakanın %74'ü, 11 px yazı) ve katalog düğmesi (12 px yazı). */
const onBoard = (text: string) => widthOf(text, 11, -0.22) <= 67;
const inShop = (text: string) => widthOf(text, 12, -0.12) <= 71;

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
  it("kısa ad 1280 px pencerede altıgene ve katalog düğmesine sığar", () => {
    const bad = KINDS.flatMap((k) => LANGS.map(([, t]) => t(SPECS[k].short)).filter((s) => !onBoard(s) || !inShop(s)));
    expect(bad).toEqual([]);
  });
  it("birden çok alınan aracın adı sıra numarasıyla da sığar", () => {
    // Tasarımın çözümlerinde ve tuzaklarında iki ya da daha çok alınanlar; ayrıca kapasitesi olan her işçi.
    type Proof = Record<string, { run: Record<string, number>[]; loses: { build: Record<string, number> }[] }>;
    const proof = JSON.parse(fs.readFileSync(path.join(process.cwd(), "tests/arena/proof.json"), "utf8")) as Proof;
    const many = new Set<string>(TOOLS.filter((k) => SPECS[k].role === "worker" && hasCapacity(k)));
    for (const { run, loses } of Object.values(proof)) {
      const total: Record<string, number> = {};
      for (const step of run) for (const [k, n] of Object.entries(step)) total[k] = (total[k] ?? 0) + n;
      for (const build of [total, ...loses.map((l) => l.build)]) for (const [k, n] of Object.entries(build)) if (n > 1) many.add(k);
    }
    expect(many.size).toBeGreaterThan(20);
    const bad = KINDS.filter((k) => many.has(k)).flatMap((k) => LANGS.map(([, t]) => `${t(SPECS[k].short)} #2`).filter((s) => !onBoard(s)));
    expect(bad).toEqual([]);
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
  it("ilk dalganın olayı kart önermez: kart ilk dalgadan sonra gelir", () => {
    const first = [...new Set(SHOPS.map((s) => s.events[0]))];
    expect(first).toEqual(expect.arrayContaining(["regionLag", "campaign"]));
    expect(first.filter((e) => /\bkart/i.test(EVENTS[e].counter) || /\bcard/i.test(tEn(EVENTS[e].counter)))).toEqual([]);
  });
  /** Dalgadan önceki örnek kurulum + yalnız önerilen alım: dalga geçiliyor mu? `says`, önerinin bunu söyleyen kısmı. */
  it.each<[EventId, string, number, Build, boolean, RegExp]>([
    ["dbBackup", "global-launch", 4, { replica: 1 }, false, /biri yetmezse ikincisini/],
    ["dbBackup", "global-launch", 4, { replica: 2 }, true, /Önbellek, okuma replikası/],
    ["dbBackup", "global-launch", 4, { redis: 1 }, true, /Önbellek, okuma replikası/],
    ["dbBackup", "nearby", 4, { replica: 1 }, true, /Önbellek, okuma replikası/],
    ["serverCrash", "url-shortener", 4, { node: 1 }, false, /kalanlar bütün yükü taşıyabilmeli/],
    ["serverCrash", "url-shortener", 4, { node: 2, kgs: 1 }, true, /kalanlar bütün yükü taşıyabilmeli/],
    ["serviceDown", "order-events", 3, {}, false, /Redis'te tutun/],
    ["serviceDown", "order-events", 3, { redis: 1 }, true, /Redis'te tutun/],
  ])("%s önerisi ölçülenle aynı şeyi söyler: %s %i. dalga, %o", (event, id, wave, bought, wins, says) => {
    const board = finalBuild(id, designOf(id).run.slice(0, wave - 1));
    for (const [k, n] of Object.entries(bought) as [ComponentKind, number][]) board[k] = (board[k] ?? 0) + n;
    expect(SHOPS.find((s) => s.id === id)!.events[wave - 1]).toBe(event);
    expect(forecastOf(id, boardOf(id, board), wave).survived).toBe(wins);
    expect(EVENTS[event].counter).toMatch(says);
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
  it("karşı önlem, olayın geçtiği bir bölümde satılmayan bir parça türünü anmaz", () => {
    const role = (...roles: Role[]) => (k: ComponentKind) => roles.includes(SPECS[k].role);
    const is = (...kinds: ComponentKind[]) => (k: ComponentKind) => kinds.includes(k);
    const words: [string, RegExp, (k: ComponentKind) => boolean][] = [
      ["kuyruk", /kuyru[kğ]|\bqueues?\b/iu, role("queue")],
      ["önbellek", /önbelle[kğ]|\bcaches?\b/iu, role("cache")],
      ["veritabanı", /veritaban|\bdatabases?\b/iu, role("db")],
      ["sunucu", /sunucu|\bservers?\b/iu, role("app")],
      ["okuma replikası", /replika|\breplicas?\b/iu, role("replica")],
      ["yük dengeleyici", /yük dengeleyici|load balancer/iu, role("lb")],
      ["CDN", /\bCDN\b/u, is("cdn")],
      ["işçi", /işçi|\bworkers?\b/iu, role("worker")],
      ["nesne deposu", /nesne depo|object storage/iu, is("minio")],
      ["yedek veritabanı", /yedek veritabanı|standby/iu, is("standby")],
      ["ağ geçidi", /ağ geçi[td]|\bgateways?\b/iu, is("kong", "ws-gateway")],
      ["bot süzgeci", /bot süz|filters bots/iu, (k) => SPECS[k].botFilter !== undefined],
      ["pub/sub", /pub\/sub/iu, is("nats")],
      ["tarayıcı", /tarayıcıların|scanners/iu, role("gate")],
      ["bölge", /ikinci bir bölge|her bölge|second region|each region/iu, is("region-b")],
      ["duraklamasız sunucu", /etkilenmeyen bir sunucu|without this pause/iu, (k) => SPECS[k].role === "app" && !SPECS[k].gc],
    ];
    const bad = Object.values(EVENTS).flatMap((e) =>
      words.filter(([, re]) => re.test(e.counter) || re.test(tEn(e.counter))).flatMap(([word, , sells]) => SHOPS.filter((s) => s.events.includes(e.id) && !s.kinds.some(sells)).map((s) => `${e.id}: ${word} (${s.id})`)),
    );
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
  // Türkçede ek sayının okunuşuna uyar (%65'i, %60'ı); bölüme göre değişen sayı bu yüzden eksiz yazılır.
  it("isabeti bölüme göre değişen önbellek metninde sayıdan sonra ek yok", () => {
    for (let pct = 1; pct <= 95; pct++) {
      const text = [shopSummary("redis", pct / 100, tTr), ...shopStats("redis", pct / 100, tTr), ...shopStats("memcached", pct / 100, tTr)].join(" ");
      expect(text).toContain(`Okuma isabeti %${pct};`);
      expect(text).not.toMatch(/%\d+['’]/);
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
    for (const util of [NaN, 0]) expect(loadText("etcd", { ...load, load: 0, util, capacity: Infinity, unit: "" }, tTr)).toBe("çalışıyor");
    expect(loadText("encoder", { ...load, down: true }, tTr)).toBe("ARIZA · trafik yok");
    expect(toneOf(NaN)).toBe("off");
  });
});

describe("ayrıntı kartının durum rengi", () => {
  afterEach(() => vi.unstubAllGlobals());
  /** Tahtadaki bir parçanın kartı; durum satırının sınıf adı (is_ok, is_warn…) ve yazısı. */
  const status = (kind: ComponentKind, load: Partial<NodeLoad>) => {
    vi.stubGlobal("document", { documentElement: { clientWidth: 1280 } });
    vi.stubGlobal("window", { innerHeight: 800 });
    const card = createElement(HoverCard, { kind, rect: { left: 0, top: 0, width: 10, height: 10 }, hit: 0.6, load: { load: 0, util: 0, capacity: 10, unit: "", note: "", ...load } });
    const html = renderToStaticMarkup(createElement(I18nProvider, { lang: "tr", catalog: {} as Catalog } as ComponentProps<typeof I18nProvider>, card));
    const m = html.match(/<p class="([^"]*is_[^"]*)">(.*?)<\/p>/)!;
    return `${m[1].match(/is_(ok|warn|bad|off)/)![1]} ${m[2].replace(/<[^>]*>/g, "")}`;
  };
  it("dolacak sınırı olmayan parça, yükü ne yazarsa yazsın, sağlıklı görünür", () => {
    const free = TOOLS.filter((k) => !hasCapacity(k));
    expect(free.length).toBeGreaterThan(20);
    for (const k of free) for (const util of [0, 0.7, 3, NaN, Infinity]) expect(status(k, { load: 40, util, capacity: Infinity }), `${k} ${util}`).toBe("ok çalışıyor");
  });
  it("okuma replikası tahtadaki yükünü ve doluluğunu gösterir", () => {
    const kinds: ComponentKind[] = ["client", "node", "mysql", "replica"];
    const board: Board = {
      ...({} as Board),
      nodes: kinds.map((kind, i) => ({ id: kind, kind, at: [i, 0], boughtWave: 0, paid: 0 })),
      links: [["client", "node"], ["node", "mysql"], ["mysql", "replica"]].map(([from, to]) => ({ from, to })),
    };
    const at = (requests: number) => simulate(board, { requests, seconds: 1, readShare: 0.9, spike: 1, label: "", reward: 0 }, 1, undefined, { exact: true }).loads.replica;
    for (const [requests, tone] of [[30, "ok"], [400, "bad"]] as const) {
      const load = at(requests);
      expect(hasLimit(load)).toBe(true);
      expect(load.load).toBeGreaterThan(0);
      expect(status("replica", load)).toMatch(new RegExp(`^${tone} ${load.load} okuma/sn · %${Math.round(load.util * 100)} \\(`));
    }
  });
  it("çöken parça kırmızıdır; kapasitesi olan parçanın rengi doluluğundan gelir", () => {
    expect(status("etcd", { load: 0, util: 0, down: true })).toBe("bad ARIZA · trafik yok");
    expect([0.3, 0.7, 1.2].map((util) => status("encoder", { load: 1, util }).split(" ")[0])).toEqual(["ok", "warn", "bad"]);
  });
});

describe("sunucunun veritabanı bağlantısı", () => {
  /** Örnek koşunun son tahtası, verilen bağlantılar olmadan. */
  const without = (id: string, cut: (from: Role, to: ComponentKind) => boolean): Board => {
    const board = boardOf(id, finalBuild(id, designOf(id).run));
    const kind = (key: string) => board.nodes.find((n) => n.id === key)!.kind;
    return { ...board, links: board.links.filter((l) => !cut(roleOf(kind(l.from)), kind(l.to))) };
  };
  const starts = (b: Board) => analyze(b).valid;
  const mains = (id: string) => LEVELS[id]!.data.dbKinds;

  it("yanındaki servis veritabanına yazsa da sunucu kendi bağlantısını ister", () => {
    const own = Object.keys(LEVELS).filter((id) => LEVELS[id]).flatMap((id) => {
      const board = without(id, () => false);
      const bare = without(id, (from, to) => from === "app" && mains(id).includes(to));
      expect(starts(board), id).toBe(true);
      return bare.links.length < board.links.length ? [[id, starts(bare)] as const] : [];
    });
    expect(own.map(([id]) => id)).toEqual(expect.arrayContaining(["chat", "order-events"])); // geçit, kimlik üretici ve saga da veritabanına yazar
    expect(own.filter(([, valid]) => valid)).toEqual([]);
  });
  it("işi veritabanını okumak olan servis sunucunun yerine geçer; onun da bağlı olması gerekir", () => {
    expect(LEVELS["message-archive"]!.feeds).toEqual({ "data-service": ["scylla"] });
    expect(starts(without("message-archive", (from) => from === "service"))).toBe(false);
  });
});

describe("yan yana duran parçaların bağlantıları", () => {
  const errors = (b: Board) => analyze(b).issues.filter((i) => i.level === "error").map((i) => [i.nodes, i.text]);
  const reference = (id: string) => boardOf(id, finalBuild(id, designOf(id).run));
  const without = (b: Board, from: string, to: string): Board => {
    const links = b.links.filter((l) => l.from !== from || l.to !== to);
    expect(links.length, `${from} > ${to}`).toBe(b.links.length - 1);
    return { ...b, links };
  };
  it("sunucular türleri ayrı olsa da işi bölüşür: Go bağlıyken Node.js bağlı değilse dalga başlamaz", () => {
    const board = reference("photo-meta");
    expect(board.links).toContainEqual({ from: "go-1", to: "presigner-1" });
    expect(errors(board)).toEqual([]);
    expect(errors(without(board, "node-1", "presigner-1"))).toEqual([[["node-1"], expect.stringMatching(/^Node\.js sunucu #1, işini Go sunucu( #1)? ile bölüşüyor ama Yükleme izni servisi parçasına bağlı değil: .* → Yükleme izni servisi bağlantısını da çizin\.$/)]]);
  });
  it("bir servisin arkasından varılan parça da bağlı sayılır", () => {
    const board = reference("file-sync");
    const cut = without(board, "node-1", "rabbitmq-1");
    // node-1 kuyruğa iki servisin arkasından varır: blok sunucusu ve değişiklik bildirici.
    const closed = (b: Board, from: string, kind: string): Board => ({ ...b, links: b.links.filter((l) => l.from !== from || !l.to.startsWith(kind)) });
    const oneWay = closed(cut, "rabbitmq-1", "block-server");
    for (const b of [cut, oneWay]) expect(errors(b)).toEqual([]);
    // İkinci yol da kapanınca kuyruğun bağlantısı istenir.
    expect(errors(closed(oneWay, "node-1", "sync-notifier"))).toContainEqual([["node-1"], expect.stringMatching(/^Node\.js sunucu #1, .* RabbitMQ parçasına bağlı değil/)]);
  });
  it("kuyruğun işi bir türe gitmiyorsa, birine çizilen bağlantı eşinden istenmez", () => {
    const links = ["client>envoy-1", "envoy-1>node-1", "node-1>cassandra-1", "node-1>nats-1", "node-1>ws-gateway-1", "node-1>ws-gateway-2", "node-1>snowflake-1", "node-1>snowflake-2", "nats-1>ws-gateway-1", "nats-1>ws-gateway-2", "nats-1>snowflake-2"];
    const chat = (drawn: string[]): Board => ({ ...boardOf("chat", { envoy: 1, node: 1, "ws-gateway": 2, nats: 1, cassandra: 1, snowflake: 2 }), links: drawn.map((l) => l.split(">")).map(([from, to]) => ({ from, to })) });
    expect(errors(chat(links))).toEqual([]);
    // Ağ geçidi ise mesajları NATS'tan duyar: biri dinliyorsa öteki de dinlemeli.
    expect(errors(chat(links.filter((l) => l !== "nats-1>ws-gateway-2")))).toEqual([[["ws-gateway-2"], expect.stringMatching(/NATS → WebSocket ağ geçidi #2 bağlantısını da çizin\.$/)]]);
  });
});

describe("satılan ve geri alınamayan parça", () => {
  const OLD = Object.entries(LEVELS).flatMap(([id, l]) => (Object.keys(l?.data.prebuilt ?? {}) as ComponentKind[]).filter((k) => !l!.data.catalog.includes(k)).map((k) => [id, k] as const));
  /** Oyuncunun yaptığı gibi: eski MySQL satılır, sonra bağlantılar elle çizilir. */
  const sold = (build: Build, links: string[]): Board => {
    const run = reduceRun(reduceRun(newRun(1), { type: "start", scenario: "monolith-split", seed: 1 }, tTr), { type: "remove", id: "mysql-1" }, tTr);
    expect(run.board.nodes.map((n) => n.id)).toEqual(["client", "java-1"]);
    return { ...run.board, nodes: [...run.board.nodes, ...boardOf("monolith-split", { ...build, java: 0, mysql: 0 }).nodes.filter((n) => n.kind !== "client")], links: links.map((l) => l.split(">")).map(([from, to]) => ({ from, to })) };
  };
  const said = (b: Board, t = tTr) => analyze(b, t).issues.map((i) => [i.level, i.text]);
  const OPEN = ["client>facade-1", "facade-1>module-svc-1", "module-svc-1>postgres-1"];
  const NEW: Build = { facade: 1, "module-svc": 1, postgres: 1 };

  it("eşitleyiciye tahtada da katalogda da olmayan MySQL önerilmez; parçanın kalmadığı söylenir", () => {
    const board = sold({ ...NEW, "cdc-sync": 1 }, [...OPEN, "cdc-sync-1>postgres-1"]);
    const texts = (t = tTr) => said(board, t).filter(([, text]) => text.startsWith(t(SPECS["cdc-sync"].name)));
    expect(texts()).toEqual([["warn", "Veri eşitleme (CDC) işe yaramıyor: onunla çalışan parça artık bu bölümde yok."]]);
    expect(texts(tEn)[0][1]).toMatch(/does nothing: this level no longer has a part that works with it\.$/);
    // MySQL tahtada duruyorsa ona bağlanır; katalogdaki parça ise tahtada olmasa da önerilir.
    expect(said({ ...boardOf("monolith-split", { mysql: 1, "cdc-sync": 1 }), links: [] })).toContainEqual(["warn", "Veri eşitleme (CDC) işe yaramıyor: onu MySQL parçasına bağlayın."]);
    expect(said(sold({ acl: 1 }, []))).toContainEqual(["warn", expect.stringMatching(/işe yaramıyor: onu Ayrılmış servis parçasına bağlayın\.$/)]);
  });
  it("veritabanı satılan Java için “veritabanına bağlayın” önerisi yine doğrudur: ayrılmış servisin PostgreSQL'i onu da taşır", () => {
    const errors = (links: string[]) => said(sold(NEW, [...OPEN, "facade-1>java-1", ...links])).filter(([level]) => level === "error").map(([, text]) => text);
    expect(errors([])).toEqual([expect.stringMatching(/Sunucuyu bir veritabanına bağlayın\.$/)]);
    expect(errors(["java-1>postgres-1"])).toEqual([]);
  });
  it("hiçbir bölümde uyarı ya da ret nedeni, elde kalmayan parçayı adıyla önermez", () => {
    expect(OLD).toContainEqual(["monolith-split", "mysql"]);
    for (const [id, gone] of OLD) {
      const { catalog, prebuilt } = LEVELS[id]!.data;
      const all = boardOf(id, Object.fromEntries([...new Set([...catalog, ...(Object.keys(prebuilt!) as ComponentKind[])])].map((k) => [k, k === gone ? 0 : 1])));
      const ids = all.nodes.map((n) => n.id);
      const texts = [all, { ...all, links: [] }].flatMap((b) => [...said(b).map(([, text]) => text), ...ids.flatMap((a) => ids.filter((z) => z !== a).map((z) => canConnect(b, a, z, tTr)).flatMap((c) => (c.ok ? [] : [c.reason])))]);
      expect(texts.length).toBeGreaterThan(20);
      expect(texts.filter((text) => text.includes(SPECS[gone].name)), `${id}: ${gone}`).toEqual([]);
    }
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
