import fs from "node:fs";
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { billOf, billText } from "@/components/game/bill";
import Board2D from "@/components/game/Board2D";
import Board3D from "@/components/game/Board3D";
import { closeParts, closeText } from "@/components/game/forecast";
import { newTools, trackOf } from "@/components/game/levelInfo";
import { capacityText, loadState } from "@/components/game/partStats";
import { isPrebuilt } from "@/components/game/Prebuilt";
import { markCleared, markStars, parseStars, starCount } from "@/components/game/progress";
import { packetMaterial } from "@/components/game/scene3d";
import { LINK_KIND, PACKET_PATH } from "@/components/game/shared";
import { goalsOf } from "@/components/game/Stars";
import { COLOR } from "@/components/game/StatusIcon";
import WaveBar from "@/components/game/WaveBar";
import { I18nProvider } from "@/i18n/context";
import { makeT, tTr, type T } from "@/i18n/core";
import { en } from "@/i18n/en";
import { analyze, type Board, type GNode } from "@/lib/game/board";
import { SPECS, type ComponentKind } from "@/lib/game/components";
import { LEVELS } from "@/lib/game/levels";
import type { LevelDef } from "@/lib/game/levels/types";
import { newRun, reduceRun, type Action, type Run } from "@/lib/game/run";
import { catalogOf, SCENARIOS } from "@/lib/game/scenario";
import { baseMods, forecast, outlookOf, type NodeLoad, type WaveResult } from "@/lib/game/simulation";

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) });
});
afterEach(() => void vi.unstubAllGlobals());
/** Boş tuval: 3B dokular çizilir gibi yapılır; node ortamında gerçek tuval yok. */
const fakeCanvas = () => {
  const pen = new Proxy({} as Record<string, unknown>, { get: () => () => pen, set: () => true });
  vi.stubGlobal("document", { createElement: () => ({ getContext: () => pen }) });
};
const CLEARED = "archoptima-game-cleared";
const STARS = "archoptima-game-stars";
const go = (run: Run, ...actions: Action[]) => actions.reduce((r, a) => reduceRun(r, a, tTr), run);

describe("yıldız kaydı", () => {
  it("en iyi koşu kalır: daha az ya da eşit yıldızlı koşu onu silmez", () => {
    markStars("weather-api", [true, true, false]);
    markStars("weather-api", [true, false, false]);
    markStars("weather-api", [true, false, true]);
    expect(store.get(STARS)).toBe('{"weather-api":"110"}');
    markStars("weather-api", [true, true, true]);
    markStars("pastebin", [true, false, false]);
    expect(JSON.parse(store.get(STARS)!)).toEqual({ "weather-api": "111", pastebin: "100" });
  });
  it("eski tamamlanma kaydına dokunmaz, yıldızsız sonucu yazmaz", () => {
    store.set(CLEARED, '["blog"]');
    markStars("weather-api", [false, false, false]);
    expect(store.has(STARS)).toBe(false);
    markStars("weather-api", [true, false, false]);
    expect(store.get(CLEARED)).toBe('["blog"]');
    markCleared("weather-api");
    expect(store.get(CLEARED)).toBe('["blog","weather-api"]');
  });
  it("bozuk kayıt oyunu durdurmaz", () => {
    for (const raw of ["", "null", "[]", "3", "{bozuk"]) expect(parseStars(raw), raw).toEqual({});
    expect(parseStars('{"a":"101","b":"12","c":5,"d":"1111"}')).toEqual({ a: [true, false, true] });
    expect(starCount([true, false, true])).toBe(2);
  });
});

describe("bölüm kartı", () => {
  it("her bölümün konusu var; sözleşmeli bölümünki kendi verisinden gelir", () => {
    const known = ["foundations", "messaging", "media", "data", "money", "infra", "location"];
    for (const s of SCENARIOS) expect(known, s.id).toContain(trackOf(s));
    for (const s of SCENARIOS) if (s.level) expect(trackOf(s), s.id).toBe(s.level.data.track);
  });
  it("bir araç yalnız ilk satıldığı bölümde yeni sayılır ve orada satılır", () => {
    const seen = new Set<string>();
    for (const s of SCENARIOS)
      for (const kind of newTools(s)) {
        expect(catalogOf(s), `${s.id} ${kind}`).toContain(kind);
        expect(seen.has(kind), `${s.id} ${kind}`).toBe(false);
        seen.add(kind);
      }
    expect(newTools(SCENARIOS.find((s) => s.id === "weather-api")!)).toContain("cdn");
  });
  it("hedefler yıldız sırasıyla yazar ve harcama sınırını söyler", () => {
    for (const level of Object.values(LEVELS)) {
      const goals = goalsOf(level, tTr);
      expect(goals, level.id).toHaveLength(3);
      expect(goals[1], level.id).toContain(`$${level.stars.spent} `);
      expect(goals[2], level.id).toBe(level.stars.third.text);
    }
  });
});

describe("ayar ve başlangıç tahtası", () => {
  const start = () => go(newRun(1), { type: "start", scenario: "weather-api" });
  it("ayar, parçası tahtadayken ve yalnız kurarken değişir", () => {
    const run = start();
    expect(run.dial).toBe("10s");
    expect(go(run, { type: "dial", option: "60s" }).dial).toBe("10s");
    const withCdn = go(run, { type: "place", kind: "cdn" }, { type: "dial", option: "60s" });
    expect(withCdn.dial).toBe("60s");
    expect(go(withCdn, { type: "dial", option: "yok" }).dial).toBe("60s");
    expect(go({ ...withCdn, phase: "cards" }, { type: "dial", option: "1h" }).dial).toBe("60s");
  });
  it("yalnız baştan verilen parça işaretlenir; satın alınan ve kartla gelen işaretlenmez", () => {
    const run = start();
    const node = (over: Partial<GNode>): GNode => ({ id: "go-1", kind: "go", at: [3, 2], boughtWave: 0, paid: 0, ...over });
    expect(isPrebuilt(run, node({}))).toBe(false); // bu bölümde başlangıç tahtası yok
    const level = LEVELS["weather-api"];
    const before = level.data.prebuilt;
    (level as { data: LevelDef["data"] }).data.prebuilt = { go: 1 };
    try {
      expect(isPrebuilt(run, node({}))).toBe(true);
      expect(isPrebuilt(run, node({ paid: 45 }))).toBe(false);
      expect(isPrebuilt(run, node({ boughtWave: 1 }))).toBe(false);
      expect(isPrebuilt(run, node({ id: "sqlite-1", kind: "sqlite" }))).toBe(false);
    } finally {
      level.data.prebuilt = before;
    }
  });
});

const EN_DIR = "src/i18n/en";
const tEn = makeT(Object.assign({}, ...(fs.readdirSync(EN_DIR, { recursive: true }) as string[]).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(fs.readFileSync(`${EN_DIR}/${f}`, "utf8")))));
const LANGS: [string, T][] = [["tr", tTr], ["en", tEn]];

describe("parça paneli", () => {
  /** Metni henüz yazılmamış araç (tools paketi) dışında hepsi. */
  const kinds = (Object.keys(SPECS) as ComponentKind[]).filter((k) => k !== "client" && SPECS[k].stats);
  const mods = { ...baseMods(0.65), appBonus: 8, lbBonus: 60, dbRead: 25, dbWrite: 10 };
  const load = (over: Partial<NodeLoad>): NodeLoad => ({ load: 12.5, capacity: 25, util: 0.5, unit: "istek/sn", note: "", ...over });
  /** Panelde görünmemesi gerekenler: eksik sayı, boş birim, çizgi, bağlam eki. */
  const bad = /undefined|NaN|Infinity|null|—|##|\{|\}|^\s*$|:\s*$|: ·|· ·|\d\s*$/;

  it.each(LANGS)("SPECS'teki her araç okunur bir kapasite satırı yazar (%s)", (_, t) => {
    for (const kind of kinds)
      for (const hit of [0.65, 0]) {
        const text = capacityText(kind, { ...mods, cacheHit: hit }, t);
        expect(text, kind).not.toMatch(bad);
        const { capacity, readCapacity, role } = SPECS[kind];
        if (readCapacity !== undefined) expect(text, kind).toContain(`${readCapacity + 25} `);
        else if (capacity !== undefined) expect(text, kind).toContain(`: ${capacity + (role === "app" ? 8 : role === "lb" ? 60 : 0)} `);
        else expect(text, kind).not.toMatch(/^(Kapasite|Capacity):/);
      }
  });
  it.each(LANGS)("SPECS'teki her aracın yükü okunur yazar; sınırı olmayan parça yüzde göstermez (%s)", (_, t) => {
    for (const kind of kinds) {
      const full = loadState(kind, load({ unit: t("istek/sn") }), t);
      expect(`${full.load} ${full.state}`, kind).not.toMatch(bad);
      expect(full, kind).toMatchObject({ tone: "ok", full: 0.5 });
      for (const free of [load({ load: 0, capacity: Infinity, util: 0 }), load({ capacity: Infinity, util: 0 }), load({ load: NaN, capacity: 0, util: NaN }), load({ util: Infinity })])
        expect(loadState(kind, free, t), kind).toEqual({ state: t("çalışıyor"), tone: "ok" });
      expect(loadState(kind, load({ load: 0, capacity: 0, util: 0, down: true }), t), kind).toEqual({ state: t("ARIZA · trafik yok"), tone: "bad" });
    }
    expect(loadState("client", load({ load: 87, capacity: Infinity, util: 0, unit: t("istek/sn") }), t)).toEqual({ load: `87 ${t("istek/sn")}` });
  });
  it("bilinen parçaların satırları", () => {
    expect(capacityText("go", mods, tTr)).toBe("Kapasite: 53 istek/sn");
    expect(capacityText("nginx", mods, tEn)).toBe("Capacity: 230 req/s");
    expect(capacityText("redis", mods, tTr)).toBe("Kapasite: 600 işlem/sn · %65 isabet");
    expect(capacityText("cdn", mods, tTr)).toBe("Kapasite: 5000 istek/sn · %33 okuma isabeti");
    expect(capacityText("postgres", mods, tTr)).toBe("Kapasite: 90 okuma + 50 yazma /sn");
    expect(capacityText("replica", mods, tTr)).toBe("Kısaca: +%90 okuma kapasitesi · yazma yok");
    expect(loadState("kafka", load({ load: 380, capacity: 400, util: 0.95, unit: "" }), tTr)).toEqual({ load: "380 mesaj/sn", state: "%95 (sınırda)", tone: "warn", full: 0.95 });
  });
});

describe("tahta", () => {
  const free = (Object.keys(SPECS) as ComponentKind[]).filter((k) => !["client", "replica"].includes(k) && SPECS[k].capacity === undefined && SPECS[k].readCapacity === undefined);
  const nothing = () => {};
  /** Tek parçalı tahtayı çizer; parçanın düğmesini (erişilebilir adı ve görünen yazısı) döndürür. */
  const draw = (View: typeof Board2D | typeof Board3D, kind: ComponentKind, load: NodeLoad) => {
    const board: Board = { nodes: [...newRun(1).board.nodes, { id: "part", kind, at: [3, 2], boughtWave: 0, paid: 0 }], links: [] };
    const view = createElement(View, {
      board, topo: { ...analyze(board, tTr), issues: [], idle: [] }, forecast: { loads: { part: load }, down: [] } as unknown as WaveResult,
      selection: null, tool: { type: "none" }, editable: true, hover: null, dragging: null, playing: false, reducedMotion: true, prebuilt: new Set<string>(),
      onNodeActivate: nothing, onNodePointerDown: nothing, onPortPointerDown: nothing, onNodeKey: nothing, onBackground: nothing, onDisconnect: nothing, onHover: nothing,
      resolverRef: { current: null }, apiRef: { current: null },
    });
    return renderToStaticMarkup(createElement(I18nProvider, { lang: "tr", catalog: {} } as unknown as Parameters<typeof I18nProvider>[0], view)).match(/<button[^>]*sütun 4 satır 3[^]*?<\/button>/)![0];
  };
  it.each([["2B", Board2D], ["3B", Board3D]] as const)("kapasitesi olmayan parça yüzde göstermez, çalışıyor der (%s)", (_, View) => {
    fakeCanvas();
    expect(free).toEqual(expect.arrayContaining(["keepalived", "rollouts", "acl", "cdc-sync", "dlq", "standby"]));
    for (const kind of free) {
      const html = draw(View, kind, { load: 0, capacity: Infinity, util: 0, unit: "istek/sn", note: "" });
      expect(html, kind).toMatch(/aria-label="[^"]*, çalışıyor"/);
      expect(html.replace(/style="[^"]*"/g, ""), kind).not.toMatch(/%\d|doluluk/);
    }
    // Ayarı kapalı parça: çalışmaz, ama arızalı da değildir; işareti gri çizgidir.
    const off = draw(View, "autoscaler", { load: 0, capacity: Infinity, util: 0, unit: "", note: "", off: true });
    expect(off).toMatch(/aria-label="[^"]*, kapalı"/);
    expect(off).not.toMatch(/çalışıyor|arızalı|ARIZA|%\d/);
    expect(off).toContain('d="M5.4 8h5.2"');
    if (View === Board2D) expect(off).toContain("kapalı</small>");
    const client = draw(View, "client", { load: 212.5, capacity: Infinity, util: 0, unit: "istek/sn", note: "" });
    if (View === Board2D) expect(client).toMatch(/aria-label="[^"]*213 istek\/sn üretir"[^]*>213 istek\/sn</);
    expect(client.replace(/style="[^"]*"/g, "")).not.toMatch(/212/);
    const go = draw(View, "go", { load: 9, capacity: 45, util: 0.2, unit: "istek/sn", note: "" });
    expect(go).toMatch(/aria-label="[^"]*tahmini doluluk %20 \(rahat\)"/);
    expect(go).toContain(">%20<");
  });
});

describe("kıl payı tahmin", () => {
  const nothing = () => {};
  const page = (lang: "tr" | "en", view: ReactElement) => renderToStaticMarkup(createElement(I18nProvider, { lang, dict: lang === "en" ? en : undefined, catalog: {} } as unknown as Parameters<typeof I18nProvider>[0], view));
  /** Bölümün ilk dalgasında, yükü adım adım artırarak bulunan ilk kıl payı tahmin. */
  const closeCall = (id: string, parts: ComponentKind[], ok: (f: WaveResult) => boolean) => {
    const bought = go({ ...go(newRun(1), { type: "start", scenario: id }), budget: 999 }, ...parts.map((kind) => ({ type: "place", kind }) as const));
    const chain = ["client", ...bought.board.nodes.filter((n) => n.id !== "client").map((n) => n.id)];
    const run = go(bought, ...chain.slice(1).map((to, i) => ({ type: "connect", from: chain[i], to }) as const));
    const sc = SCENARIOS.find((s) => s.id === id)!;
    for (let requests = 100; requests < 3000; requests++) {
      const f = forecast(run.board, { ...sc.waves[0], requests }, run.mods, sc.latencyGoalMs)!;
      if (outlookOf(f) === "close" && ok(f)) return { run, topo: analyze(run.board, tTr), f };
    }
    throw new Error("kıl payı bulunamadı");
  };
  const cases = [["blog", ["python", "sqlite"]], ["weather-api", ["node", "mysql"]]] as [string, ComponentKind[]][];
  const bar = ({ run, topo, f }: ReturnType<typeof closeCall>, lang: "tr" | "en" = "tr") => page(lang, createElement(WaveBar, { run, topo, forecast: f, playing: false, onStart: nothing, onShow: nothing, onDial: nothing }));

  it.each(cases)("%s: dalga paneli ne yeşil ne kırmızı; nedenini yazar", (id, parts) => {
    const c = closeCall(id, parts, () => true);
    const html = bar(c);
    const say = html.match(/<p id="run-why"[^]*?<\/p>/)![0];
    expect(say).toContain(closeText(c.f, tTr)!);
    expect(say).toMatch(/^<p id="run-why" class="[^"]*close/);
    expect(say).toContain(`fill="${COLOR.close}"`);
    expect(html).not.toContain("Hazır: bu dalga geçer görünüyor.");
    expect(html).toMatch(/<span class="[^"]*srOnly[^"]*">kıl payı<\/span>/);
    expect(bar(c, "en")).toContain(closeText(c.f, tEn)!);
    expect(closeText(c.f, tEn)).toMatch(/^Close call: /);
    // Aynı tahta en yüksek yükte de kazanıyorsa panel yeşil kalır.
    expect(bar({ ...c, f: { ...c.f, close: undefined } })).toContain("Hazır: bu dalga geçer görünüyor.");
  });
  it("cümle neyin taştığını ya da gecikmenin kaç ms olacağını söyler", () => {
    const slow = closeCall("blog", ["python", "sqlite"], (f) => !f.close!.errors);
    expect(closeText(slow.f, tTr)).toBe(`Kıl payı: yük biraz fazla gelirse gecikme ${slow.f.close!.latencyMs} ms olur ve dalga kaybedilir.`);
    expect(slow.f.close!.latencyMs).toBeGreaterThanOrEqual(SCENARIOS.find((s) => s.id === "blog")!.latencyGoalMs);
    const worst = { ...slow.f.close!, errors: 3, bottleneck: { id: "python-1", util: 1.01, label: "Python sunucu" }, loads: { "python-1": { load: 1, capacity: 1, util: 1.01, unit: "", note: "" }, "sqlite-1": { load: 1, capacity: 1, util: 0.9, unit: "", note: "" } } };
    expect(closeText({ ...slow.f, close: worst }, tTr)).toBe("Kıl payı: yük biraz fazla gelirse Python sunucu taşar ve dalga kaybedilir.");
    expect([...closeParts({ ...slow.f, close: worst }, tTr)]).toEqual([["python-1", "kıl payı: yük biraz fazla gelirse taşar"]]);
    expect(closeText({ ...slow.f, close: { ...worst, errors: 0, broken: [0] } }, tTr)).toBe("Kıl payı: yük biraz fazla gelirse dalga kaybedilir.");
    expect([closeText({ ...slow.f, close: undefined }, tTr), closeText(null, tTr), closeParts(null, tTr).size]).toEqual([null, null, 0]);
  });
  it.each(cases.flatMap(([id, parts]) => ([["2B", Board2D], ["3B", Board3D]] as const).map(([name, View]) => [id, name, parts, View] as const)))("%s, %s tahta: parça işaret, yazı ve erişilebilir adla ayrılır", (id, _, parts, View) => {
    fakeCanvas();
    const c = closeCall(id, parts, () => true);
    const near = closeParts(c.f, tTr);
    expect(near.size).toBeGreaterThan(0);
    const html = page("tr", createElement(View, {
      board: c.run.board, topo: c.topo, forecast: c.f, selection: null, tool: { type: "none" }, editable: true, hover: null, dragging: null, playing: false, reducedMotion: true, prebuilt: new Set<string>(),
      onNodeActivate: nothing, onNodePointerDown: nothing, onPortPointerDown: nothing, onNodeKey: nothing, onBackground: nothing, onDisconnect: nothing, onHover: nothing,
      resolverRef: { current: null }, apiRef: { current: null },
    }));
    const buttons = html.match(/<button[^>]*sütun[^]*?<\/button>/g)!.filter((b) => b.includes("kıl payı"));
    expect(buttons).toHaveLength(near.size);
    for (const b of buttons) {
      expect(b).toMatch(/aria-label="[^"]*tahmini doluluk %\d+ \([^)]*\), kıl payı: yük biraz fazla gelirse [^"]*"/);
      expect(b).toContain(">kıl payı</span>");
      expect(b).toContain(`fill="${COLOR.close}"`);
    }
  });
  it("rengi hiçbir bağlantının ya da başka durumun rengi değildir", () => {
    const others = [...Object.values(LINK_KIND).map((k) => k.color), ...Object.entries(COLOR).filter(([k]) => k !== "close").map(([, c]) => c)];
    expect(others).not.toContain(COLOR.close);
  });
});

describe("dalga panelinin ayrıntısı", () => {
  const nothing = () => {};
  it("veritabanına yapılan yazmayı yazar, kullanıcıların yazmasını değil", () => {
    const run = go(newRun(1), { type: "start", scenario: "blog" }, { type: "place", kind: "python" }, { type: "place", kind: "sqlite" }, { type: "connect", from: "client", to: "python-1" }, { type: "connect", from: "python-1", to: "sqlite-1" });
    const sc = SCENARIOS.find((s) => s.id === "blog")!;
    const f = { ...forecast(run.board, sc.waves[0], run.mods, sc.latencyGoalMs)!, writeDemand: 7, dbWrites: 3.5 };
    const view = createElement(WaveBar, { run, topo: analyze(run.board, tTr), forecast: f, playing: false, onStart: nothing, onShow: nothing, onDial: nothing });
    expect(renderToStaticMarkup(createElement(I18nProvider, { lang: "tr", catalog: {} } as unknown as Parameters<typeof I18nProvider>[0], view))).toContain(`Veritabanı: ${String(f.dbReads).replace(".", ",")} okuma, 3,5 yazma /sn`);
  });
  it("okuma payını motorun kullandığı gibi yazar: klasik bölümde en çok %95, yük modeli olanda olduğu gibi", () => {
    for (const s of SCENARIOS) {
      const run = go(newRun(1), { type: "start", scenario: s.id });
      s.waves.forEach((w, waveIndex) => {
        const html = renderToStaticMarkup(createElement(I18nProvider, { lang: "tr", catalog: {} } as unknown as Parameters<typeof I18nProvider>[0], createElement(WaveBar, { run: { ...run, waveIndex }, topo: analyze(run.board, tTr), forecast: null, playing: false, onStart: nothing, onShow: nothing, onDial: nothing })));
        if (s.id === "supply-chain") return expect(html).not.toContain("okuma"); // veritabanı yok, pay da yok (ui-text.test.ts)
        expect(html, `${s.id} ${waveIndex + 1}`).toContain(`%${Math.round((s.level ? w.readShare : Math.min(0.95, w.readShare)) * 100)} okuma`);
      });
    }
  });
});

describe("3B paketler", () => {
  it("her trafik türünün biçimi 2B'deki yoldan çizilir", () => {
    const drawn: string[] = [];
    vi.stubGlobal("Path2D", class { constructor(d: string) { drawn.push(d); } });
    fakeCanvas();
    const maps = Object.values(LINK_KIND).map((k) => packetMaterial(k.shape, k.color, false).map);
    expect(drawn).toEqual(Object.values(LINK_KIND).map((k) => PACKET_PATH[k.shape]));
    expect(new Set(maps).size).toBe(maps.length);
  });
});

describe("bölümün faturası", () => {
  const level = LEVELS["weather-api"] as { data: LevelDef["data"] };
  const start = () => go(newRun(1), { type: "start", scenario: "weather-api" });
  const result = (over: Partial<WaveResult & { bill: number }>) => ({ survived: true, ...over }) as WaveResult;
  const withBill = (check: () => void) => {
    const before = level.data.bill;
    level.data.bill = { kind: "cdn", perWave: 6 };
    try {
      check();
    } finally {
      level.data.bill = before;
    }
  };
  it("faturası olmayan bölümde satır yok", () => {
    expect(billText(start(), result({}), false, tTr)).toBeNull();
    expect([billOf(null), billOf(result({})), billOf(result({ bill: 6 }))]).toEqual([0, 0, 6]);
  });
  it("kurarken kuralı, parça konunca sıradaki tutarı söyler; son dalgada susar", () =>
    withBill(() => {
      const run = start();
      const placed = go(run, { type: "place", kind: "cdn" });
      expect(billText(run, null, false, tTr)).toBe("Fatura: Cloudflare CDN tahtadayken her dalgadan sonra kesilir");
      expect(billText(placed, null, false, tTr)).toBe("Fatura: Cloudflare CDN tahtadayken her dalgadan sonra kesilir");
      expect(billText(placed, result({ bill: 6 }), false, tTr)).toBe("Fatura: bu dalga geçilince −$6 (Cloudflare CDN)");
      expect(billText(placed, result({ bill: 6 }), false, tEn)).toBe("Bill: −$6 after this wave (Cloudflare CDN)");
      expect(billText(placed, result({}), false, tTr)).toBe("Fatura: bu dalgadan sonra yok");
      expect(billText({ ...placed, waveIndex: 4 }, result({}), false, tTr)).toBeNull();
    }));
  it("koşu bitince yalnız ödenen faturaların toplamını yazar; oynatma bitmeden sonucu söylemez", () =>
    withBill(() => {
      const history = [result({ bill: 6 }), result({ bill: 20 }), result({ bill: 6, survived: false })];
      const lost: Run = { ...start(), waveIndex: 2, phase: "lost", history };
      expect(billText(lost, history[2], false, tTr)).toBe("Faturalar: −$26, harcamaya dahil");
      expect(billText(lost, history[2], true, tTr)).toBe("Fatura: bu dalga geçilince −$6 (Cloudflare CDN)");
      expect(billText({ ...lost, phase: "won", history: [result({})] }, null, false, tTr)).toBeNull();
    }));
});
