import fs from "node:fs";
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BrokenRules, DAMAGE_WORD } from "@/components/game/Damage";
import { DialHint, DialSetting } from "@/components/game/Dial";
import { focusSoon, INSPECTOR, NEXT_STEP, partButton } from "@/components/game/focus";
import { forecastFor } from "@/components/game/forecast";
import { Inspector } from "@/components/game/Game";
import { loadText, shopStats } from "@/components/game/HoverCard";
import { newTools, readsHit, shownHit, wholeRate } from "@/components/game/levelInfo";
import { capacityText, loadState, passedText } from "@/components/game/partStats";
import ScenarioSelect from "@/components/game/ScenarioSelect";
import { Goals } from "@/components/game/Stars";
import WaveBar from "@/components/game/WaveBar";
import { I18nProvider } from "@/i18n/context";
import { makeT, tenths, tTr } from "@/i18n/core";
import { en } from "@/i18n/en";
import { analyze, type Board, type GNode } from "@/lib/game/board";
import { SPECS, type ComponentKind } from "@/lib/game/components";
import { LEVELS } from "@/lib/game/levels";
import { data as ledger } from "@/lib/game/levels/data/ledger";
import { data as publicApi } from "@/lib/game/levels/data/public-api";
import { data as webCrawler } from "@/lib/game/levels/data/web-crawler";
import type { Damage, LevelDef } from "@/lib/game/levels/types";
import { newRun, reduceRun, type Action, type Run } from "@/lib/game/run";
import { SCENARIOS, TUTORIAL } from "@/lib/game/scenario";
import { baseMods, crowdNote, simulate, type Mods, type NodeLoad, type WaveResult } from "@/lib/game/simulation";
import { boardOf, designOf, finalBuild, forecastOf } from "./kit";

/** Ekranda okunanlar: parça paneli, dalga çubuğu, hedefler ve bölüm kartları doğru sayıyı ve sözü yazıyor mu? */

/** Next resmin boyutunu derlerken okur; burada derleme yok. */
vi.mock("@/components/game/poses", () => ({ POSES: { wave: { right: { src: "/wave-right.webp", width: 10, height: 10 } } } }));
afterEach(() => void vi.unstubAllGlobals());

const tEn = makeT(en);
const go = (run: Run, ...actions: Action[]) => actions.reduce((r, a) => reduceRun(r, a, tTr), run);
const html = (view: ReactElement) => renderToStaticMarkup(createElement(I18nProvider, { lang: "tr", catalog: {} } as unknown as Parameters<typeof I18nProvider>[0], view));
/** Etiketleri atılmış metin: ekranda okunan. */
const text = (view: ReactElement) => html(view).replace(/<[^>]+>/g, " ").replace(/&lt;/g, "<").replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, " ");
const weather = LEVELS["weather-api"]!;
/** Motorun bölüm dalı bu dalda henüz yoksa ayarın ve bölüm kartının etkisi ölçülemez. */
const ENGINE = fs.existsSync("src/lib/game/levels/engine.ts");
const nothing = () => {};

describe("bölüm kartı", () => {
  it("kendi kataloğu olan bölümde ilk kez satılan her araç yazar, daha önce satılan yazmaz", () => {
    const own = [TUTORIAL, ...SCENARIOS].filter((s) => s.catalog);
    expect(own.length).toBeGreaterThan(2);
    for (const s of own.slice(1)) expect([...newTools(s)].sort(), s.id).toEqual(s.catalog!.filter((k) => own.find((x) => x.catalog!.includes(k)) === s).sort());
  });
  it("okuma ve yazma payı yalnız veritabanı olan bölümde yazar: kartta da dalga ayrıntısında da", () => {
    const page = text(createElement(ScenarioSelect, { current: "blog", onStart: nothing }));
    const card = (title: string) => page.slice(page.indexOf(` ${title} `)).split("Odak: ")[0];
    const calm = { ...forecastOf("weather-api", boardOf("weather-api", designOf("weather-api").run[0]), 1), dbReads: 0, dbWrites: 0 };
    const bar = (id: string) => {
      const run = go(newRun(1), { type: "start", scenario: id });
      return text(createElement(WaveBar, { run, topo: analyze(run.board, tTr), forecast: calm, playing: false, onStart: nothing, onShow: nothing, onDial: nothing }));
    };
    const pipeline = LEVELS["supply-chain"]!;
    expect(card(pipeline.title)).toMatch(/ms/);
    expect(card(pipeline.title)).not.toMatch(/yazma|önbellek/);
    expect(bar("supply-chain")).toContain("100 istek · 10 sn · ödül $45");
    expect(bar("supply-chain")).not.toMatch(/okuma|yazma/);
    const english = renderToStaticMarkup(createElement(I18nProvider, { lang: "en", dict: en, catalog: {} } as unknown as Parameters<typeof I18nProvider>[0], createElement(ScenarioSelect, { current: "blog", onStart: nothing }))).replace(/<[^>]*>/g, " ");
    const cardEn = (title: string) => english.slice(english.indexOf(` ${tEn(title)} `)).split(tEn("Odak: {focus}", { focus: "" }).trim())[0];
    expect(cardEn(pipeline.title)).toMatch(/ms/);
    expect(cardEn(pipeline.title)).not.toMatch(/writes|cache/);
    expect(cardEn(LEVELS["weather-api"]!.title)).toMatch(/\d+% +writes/);
    for (const id of ["weather-api", "web-crawler", "blog"]) { // uygulaması olmayan ama veri yazan bölüm ve klasik bölüm
      const s = [TUTORIAL, ...SCENARIOS].find((x) => x.id === id)!;
      expect(card(s.title), id).toMatch(/%\d+ yazma/);
      expect(bar(id), id).toMatch(/%\d+ okuma · ödül/);
      expect(bar(id), id).toMatch(/Veritabanı: 0 okuma, 0 yazma \/sn/);
    }
  });
  it("istemcinin ayrıntısı tam sayı yazar; kullanıcı ile bot toplamı tahtadaki hızdır", () => {
    const note = (users: number, bots: number, t = tTr) => crowdNote(users, bots, t);
    expect(note(87.5, 30.625)).toBe("88 kullanıcı + 30 bot"); // tahtada 118
    expect(note(87.5, 30.625, tEn)).toBe("88 users + 30 bots");
    expect(note(57.5, 0)).toBe("Dalganın tepe hızı");
    const classic: Board = { nodes: [...newRun(1).board.nodes, ...(["python", "sqlite"] as const).map((kind, i) => ({ id: `${kind}-1`, kind, at: [2 + i, 2] as [number, number], boughtWave: 0, paid: 0 }))], links: [{ from: "client", to: "python-1" }, { from: "python-1", to: "sqlite-1" }] };
    let seen = 0;
    for (const s of [TUTORIAL, ...SCENARIOS]) for (const w of s.waves) for (const seed of [0, 1, 2, 3, 4, 5, 6, 7, 8]) {
      const board = s.level ? boardOf(s.id, finalBuild(s.id, designOf(s.id).run)) : classic;
      const { load, note: shown } = simulate(board, w, seed, baseMods(s.cacheHit), { exact: !seed }, tTr).loads.client;
      const parts = shown.match(/^(\S+) kullanıcı \+ (\S+) bot$/);
      if (!parts) continue;
      seen++;
      expect(Number(parts[1]) + Number(parts[2]), `${s.id} ${w.requests} ${shown}`).toBe(wholeRate(load));
    }
    expect(seen).toBeGreaterThan(20);
  });
  it("geri sayımın ondalığı dile göre yazılır", () => {
    expect([2, 0.42, 11.96].map((x) => tenths(x, "tr"))).toEqual(["2,0", "0,4", "12,0"]);
    expect([2, 11.96].map((x) => tenths(x, "en"))).toEqual(["2.0", "12.0"]);
  });
  it("harcama tam sınırdayken hedef tutar, bir dolar fazlasında aşılır", () => {
    const line = (spent: number) => text(createElement(Goals, { level: weather, spent }));
    expect(line(weather.stars.spent)).toContain(`(şu an $${weather.stars.spent})`);
    expect(line(weather.stars.spent + 1)).toContain(`($${weather.stars.spent + 1}, aşıldı)`);
  });
  it("kart, dalga çubuğu ve hikâye aynı tepe hızı yazar", () => {
    expect([57.5, (500 / 10) * 1.15, 102.5, 87.5, 15].map(wholeRate)).toEqual([58, 58, 103, 88, 15]);
    const page = text(createElement(ScenarioSelect, { current: "blog", onStart: nothing }));
    const card = page.slice(page.indexOf(weather.title));
    expect(card).toMatch(/^[^$]* 103 tepe istek\/sn/);
    expect(page).not.toMatch(/üç kart/);
    const run = { ...go(newRun(1), { type: "start", scenario: "weather-api" }), waveIndex: 2 };
    const bar = (forecast: WaveResult | null) => text(createElement(WaveBar, { run, topo: analyze(run.board, tTr), forecast, playing: false, onStart: nothing, onShow: nothing, onDial: nothing }));
    expect(bar(null)).toContain("Gelen 58 istek/sn");
    expect(weather.story.intro[0].text).toContain("saniyede 103 istek");
    expect(weather.story.checkpoints![0].answers[2].reply).toContain("saniyede 58 istek");
  });
  it("istemcinin hızı her yerde aynı tam sayıdır; kesirli sayı Türkçede virgülle, İngilizcede noktayla yazılır", () => {
    for (const [kind, lang, say] of [["client", tTr, "213 istek/sn"], ["client", tEn, "213 req/s"], ["haproxy", tTr, "212,5 istek/sn"], ["haproxy", tEn, "212.5 req/s"]] as const) {
      const load = { load: 212.5, capacity: 250, util: 0.85, unit: lang("istek/sn"), note: "" };
      expect(loadState(kind, load, lang).load, kind).toBe(say);
      expect(loadText(kind, load, lang), kind).toMatch(new RegExp(`^${say} · `));
    }
    expect([tTr("{n} adet", { n: 1200 }), tTr("{v} sürümü", { v: "16.2" })]).toEqual(["1200 adet", "16.2 sürümü"]);
  });
  it("isabeti okumayan bölümde önbellek yüzdesi yazmaz", () => {
    expect(readsHit(weather)).toBe(true);
    for (const data of [ledger, publicApi, webCrawler]) {
      expect(data.cacheHit).toBeGreaterThan(0);
      expect(readsHit({ data })).toBe(false);
    }
    const scenario = SCENARIOS.find((s) => s.level === weather)!;
    expect([shownHit(scenario), shownHit(scenario, 0.95)]).toEqual([0.8, 0.95]);
    expect(shownHit({ ...scenario, level: { ...weather, data: publicApi } }, 0.5)).toBe(0);
    for (const s of SCENARIOS) if (!s.level) expect(shownHit(s), s.id).toBe(s.cacheHit);
    expect(shopStats("redis", 0, tTr).join()).not.toContain("%");
  });
});

describe("CDN'in arkasına geçen istek", () => {
  /** İstemci → CDN → Go → SQLite, 3. dalga: 57,5 istek, %96 okuma. */
  const built = go(
    { ...go(newRun(1), { type: "start", scenario: "weather-api" }), budget: 1000, waveIndex: 2 },
    ...(["cdn", "go", "sqlite"] as const).map((kind): Action => ({ type: "place", kind })),
    { type: "connect", from: "client", to: "cdn-1" }, { type: "connect", from: "cdn-1", to: "go-1" }, { type: "connect", from: "go-1", to: "sqlite-1" },
  );
  const panel = (run: Run, id: string, forecast = forecastFor(run, 2, tTr)) =>
    text(createElement(Inspector, { run, id, editable: true, forecastLoads: forecast, tool: { type: "none" }, onConnect: nothing, onDisconnect: nothing, onMove: nothing, onSell: nothing, onStartConnect: nothing, onDial: nothing, onClose: nothing }));
  /** Beklenen: 57,5 · (1 − 0,96 · 0,8 · pay); pay ayara göre 0,4 · 0,9 · 1, "stale" kartıyla kaçanın yarısı da CDN'de kalır. */
  const passes: [string, number, number][] = [["10s", 39.8, 26.6], ["60s", 17.8, 15.5], ["1h", 13.3, 13.3]];

  it.each(passes)("ayar %s: panel CDN için yüzde uydurmaz, sunucuya gerçekten ineni yazar", (option, plain, stale) => {
    expect(weather.dial!.options.map((o) => o.id)).toEqual(passes.map((p) => p[0]));
    for (const cards of [[], ["stale"]]) {
      const set = go(built, { type: "dial", option });
      const run: Run = { ...set, mods: { ...set.mods, cards } as Mods };
      const forecast = forecastFor(run, 2, tTr)!;
      const shown = panel(run, "cdn-1");
      expect(shown).toMatch(/Kapasite: 5000 istek\/sn(?! · %)/);
      expect(shown).not.toMatch(/okuma isabeti/);
      expect(shown).toContain(tTr("Sunuculara inen: {n} istek/sn", { n: ENGINE ? (cards.length ? stale : plain) : forecast.loads["go-1"].load }));
    }
  });
  it("payı bilinmeyen parçanın kapasite satırında yüzde yoktur", () => {
    for (const kind of (Object.keys(SPECS) as ComponentKind[]).filter((k) => SPECS[k].capacity !== undefined)) expect(capacityText(kind, baseMods(0.65), tTr, false), kind).not.toContain("%");
  });
  it("bölümde Redis ve Varnish de tahmin edilmiş yüzde yazmaz; klasik bölümde sonuç yokken taban isabet yazar", () => {
    const more = go({ ...built, waveIndex: 1 }, { type: "place", kind: "redis" }, { type: "place", kind: "varnish" });
    for (const id of ["redis-1", "varnish-1"]) expect(panel(more, id), id).not.toMatch(/Kapasite:[^%]*%/);
    const classic = go({ ...go(newRun(1), { type: "start", scenario: "blog" }), budget: 1000 }, { type: "place", kind: "redis" });
    expect(panel(classic, "redis-1", null)).toContain("Kapasite: 600 işlem/sn · %75 isabet");
    // Soğuk önbellek dalgasında tek yüzde vardır: motorun notundaki.
    const cold = { loads: { "redis-1": { load: 40, capacity: 600, util: 0.07, unit: "işlem/sn", note: "%40 isabet" } } } as unknown as WaveResult;
    expect(panel(classic, "redis-1", cold).match(/%\d+ isabet/g)).toEqual(["%40 isabet"]);
  });
  it("çalışan sunucuların yükü toplanır; sunucusu ya da sonucu olmayan tahtada satır yoktur", () => {
    const load = (n: number, down?: boolean): NodeLoad => ({ load: n, capacity: 45, util: 0.5, unit: "istek/sn", note: "", down });
    const board: Board = { nodes: ["go-1", "go-2", "go-3"].map((id): GNode => ({ id, kind: "go", at: [0, 0], boughtWave: 0, paid: 0 })), links: [] };
    const result = (loads: Record<string, NodeLoad>) => ({ loads }) as unknown as WaveResult;
    const all = result({ "go-1": load(10.1), "go-2": load(10.2), "go-3": load(0, true) });
    expect(passedText("cdn", board, all, tTr)).toBe("Sunuculara inen: 20,3 istek/sn");
    expect(passedText("varnish", board, all, tEn)).toBe("Reaching the servers: 20.3 req/s");
    expect([passedText("nginx", board, all, tTr), passedText("cdn", board, null, tTr), passedText("cdn", board, result({}), tTr)]).toEqual([null, null, null]);
  });
});

describe("tahmin ve kurallar", () => {
  const start = () => go(newRun(1), { type: "start", scenario: "weather-api" });
  it("tahmin istenen dalganındır", () => {
    const run = go({ ...start(), budget: 1000 }, { type: "place", kind: "go" }, { type: "place", kind: "sqlite" }, { type: "connect", from: "client", to: "go-1" }, { type: "connect", from: "go-1", to: "sqlite-1" });
    weather.data.waves.forEach((w, i) => expect(forecastFor(run, i, tTr), `dalga ${i + 1}`).toMatchObject({ requests: w.requests, event: w.event }));
  });
  const WORDS: Record<Damage, string> = { lost: "kayıp", duplicate: "çift", wrong: "yanlış", late: "geç kalan", unsafe: "güvensiz", down: "kesinti" };
  it("her zararın kendi kelimesi var ve kuralın yanında o yazar", () => {
    for (const [kind, word] of Object.entries(WORDS) as [Damage, string][]) {
      expect(tTr(DAMAGE_WORD[kind])).toBe(word);
      const level = { ...weather, rules: [{ damage: kind, hint: "ipucu", why: "neden" }] } as LevelDef;
      expect(text(createElement(BrokenRules, { level, broken: [0], text: "why", label: "" })).trim()).toBe(`${word} neden`);
      expect(text(createElement(BrokenRules, { level, broken: [0], text: "hint", label: "" })).trim()).toBe(`${word} ipucu`);
    }
    expect(new Set(Object.values(DAMAGE_WORD).map((w) => tEn(w))).size).toBe(6);
  });
  it("kurarken eksik (hint) yazar, kaybın nedeni (why) değil", () => {
    const run = start();
    const forecast = { loads: { client: { load: 57.5 } }, latencyMs: 20, errors: 0, broken: [0], down: [], botLoad: 0 } as unknown as WaveResult;
    const bar = text(createElement(WaveBar, { run, topo: { ...analyze(run.board, tTr), issues: [], valid: true }, forecast, playing: false, onStart: nothing, onShow: nothing, onDial: nothing }));
    expect(bar).toContain(`geç kalan ${weather.rules[0].hint}`);
    expect(bar).not.toContain(weather.rules[0].why);
    expect(bar).toContain("Hasar 1 geç kalan");
  });
  it("tahmin satırı olmuş bir arızayı anlatmaz, olacağı söyler; beklemenin nedeni ayarsa onu söyler", () => {
    const parts = ([["node"], ["postgres"]] as ComponentKind[][]).map(([kind]): Action => ({ type: "place", kind }));
    const run = { ...go({ ...go(newRun(1), { type: "start", scenario: "office-portal" }), budget: 500 }, ...parts, { type: "connect", from: "client", to: "node-1" }, { type: "connect", from: "node-1", to: "postgres-1" }), waveIndex: 1 };
    const say = (forecast: WaveResult | null, r: Run = run) => html(createElement(WaveBar, { run: r, topo: analyze(r.board, tTr), forecast, playing: false, onStart: nothing, onShow: nothing, onDial: nothing })).match(/<p id="run-why"[^]*?<\/p>/)![0];
    const crash = forecastFor(run, 1, tTr)!;
    expect([crash.broken, crash.why]).toEqual([[0], tTr(LEVELS["office-portal"]!.rules[0].why)]); // sonuç metni
    expect(say(crash)).toContain("Node.js sunucu bu dalgada çalışmayacak, yerini alacak parça da yok: bütün istekler düşer.");
    expect(say(crash)).not.toContain(crash.why);
    const calm = forecastFor({ ...run, waveIndex: 0 }, 0, tTr)!;
    const held = { ...calm, survived: false, errors: 0, latencyMs: 9999, held: { option: "5 dakika", ms: 400 } } as WaveResult;
    expect(say(held)).toContain("“5 dakika” ayarı her yanıtı 400 ms bekletir: gecikme sınırı bu yüzden aşılır.");
    expect(say({ ...held, held: undefined } as WaveResult)).toContain("Darboğaz: ");
  });
});

describe("ayarın görünüşü", () => {
  const dial = weather.dial!;
  it.each(dial.options.map((o) => [o.id, o.label]))("seçili seçenek işaretlidir ve çubukta yazar (%s)", (value, label) => {
    const radios = html(createElement(DialSetting, { dial, value, editable: true, forecast: null, onChange: nothing })).match(/<input[^>]*>/g)!;
    expect(radios).toHaveLength(3);
    expect(radios.filter((r) => r.includes("checked")).map((r) => r.match(/value="([^"]*)"/)![1])).toEqual([value]);
    const hint = (placed: boolean) => text(createElement(DialHint, { dial, value, placed, editable: true, onOpen: nothing }));
    expect(hint(true)).toContain(`${dial.title}: ${label} değiştir`);
    expect(hint(false)).toContain("önce Cloudflare CDN gerekir");
  });
  it("klavyeyle gelinen seçeneğin bütünü görünür: yalnız düğmesi değil, metni de panelin içine kayar", () => {
    type Node = { type?: unknown; props?: { children?: unknown; onFocus?: (e: unknown) => void } };
    const inputs: NonNullable<Node["props"]>[] = [];
    const walk = (node: unknown): void => {
      if (Array.isArray(node)) return node.forEach(walk);
      const { type, props } = (node ?? {}) as Node;
      if (type === "input") inputs.push(props!);
      if (props) walk(props.children);
    };
    const Probe = () => {
      const view = DialSetting({ dial, value: dial.initial, editable: true, forecast: null, onChange: nothing });
      walk(view);
      return view;
    };
    html(createElement(Probe));
    expect(inputs).toHaveLength(3);
    for (const { onFocus } of inputs) {
      const scrollIntoView = vi.fn();
      onFocus!({ currentTarget: { closest: (selector: string) => (selector === "label" ? { scrollIntoView } : null) } });
      expect(scrollIntoView.mock.calls).toEqual([[{ block: "nearest" }]]);
    }
  });
  it("kapalı ayarda parçanın paneli “kapalı” der, seçenek açılınca “çalışıyor”", () => {
    const { run: steps } = designOf("flash-sale");
    const board = boardOf("flash-sale", { ...steps[0], autoscaler: 1 });
    const id = "autoscaler-1";
    expect(analyze(board).idle).not.toContain(id);
    const state = (option: string, t = tTr) => {
      const load = forecastOf("flash-sale", board, 1, { dial: option }).loads[id];
      return [loadState("autoscaler", load, t), loadText("autoscaler", load, t)];
    };
    expect(LEVELS["flash-sale"]!.dial!.options.map((o) => o.id)).toEqual(["off", "cpu", "schedule"]);
    expect(state("off")).toEqual([{ state: "kapalı", tone: "off" }, "kapalı"]);
    expect(state("off", tEn)).toEqual([{ state: "off", tone: "off" }, "off"]);
    for (const option of ["cpu", "schedule"]) expect(state(option), option).toEqual([{ state: "çalışıyor", tone: "ok" }, "çalışıyor"]);
    const run = { ...go(newRun(1), { type: "start", scenario: "flash-sale" }), board };
    const panel = (option: string) => text(createElement(Inspector, { run: { ...run, dial: option }, id, editable: true, forecastLoads: forecastOf("flash-sale", board, 1, { dial: option }), tool: { type: "none" }, onConnect: nothing, onDisconnect: nothing, onMove: nothing, onSell: nothing, onStartConnect: nothing, onDial: nothing, onClose: nothing }));
    expect(panel("off")).toMatch(/ kapalı /);
    expect(panel("off")).not.toContain("çalışıyor");
    expect(panel("cpu")).toContain("çalışıyor");
    // Adı “Kapalı” olan her seçenek bunu işaretler; başka parçalar etkilenmez.
    for (const l of Object.values(LEVELS)) for (const o of l?.dial?.options ?? []) expect(!!o.off, `${l!.id} ${o.id}`).toBe(o.label === "Kapalı");
    expect(Object.entries(forecastOf("flash-sale", board, 1, { dial: "off" }).loads).filter(([, load]) => load.off).map(([key]) => key)).toEqual([id]);
  });
  it("ayar birkaç türün üstünde durabilir: hangisi tahtadaysa panelinde açılır, hiçbiri yoksa hepsi yazar", () => {
    const { on } = dial;
    try {
      dial.on = ["go", "node"];
      const value = dial.options.find((o) => o.id !== dial.initial)!.id;
      const run = go({ ...go(newRun(1), { type: "start", scenario: "weather-api" }), budget: 1000 }, { type: "place", kind: "cdn" }, { type: "place", kind: "go" });
      const panel = (id: string) => text(createElement(Inspector, { run, id, editable: true, forecastLoads: null, tool: { type: "none" }, onConnect: nothing, onDisconnect: nothing, onMove: nothing, onSell: nothing, onStartConnect: nothing, onDial: nothing, onClose: nothing }));
      expect(go(run, { type: "dial", option: value }).dial).toBe(value);
      expect([panel("go-1").includes(dial.title), panel("cdn-1").includes(dial.title)]).toEqual([true, false]);
      expect(text(createElement(DialHint, { dial, value, placed: false, editable: true, onOpen: nothing }))).toContain("önce Go sunucu ya da Node.js sunucu gerekir");
      dial.on = ["node", "java"];
      expect(go(run, { type: "dial", option: value }).dial).toBe(run.dial);
    } finally {
      dial.on = on;
    }
  });
});

describe("klavye odağı", () => {
  it("ekranda olan ilk yere, orada birkaç düğme varsa sonuncusuna geçer", () => {
    vi.useFakeTimers();
    try {
      const got: string[] = [];
      const button = (name: string) => ({ focus: () => got.push(name) });
      const screen: Record<string, object[]> = { [NEXT_STEP]: [button("başlat"), button("sıradaki")], [partButton("go-1")]: [button("go")] };
      vi.stubGlobal("document", { querySelectorAll: (s: string) => screen[s] ?? [] });
      focusSoon(NEXT_STEP);
      expect(got).toEqual([]); // ekran çizildikten sonra
      vi.runAllTimers();
      focusSoon(INSPECTOR, partButton("go-1"));
      focusSoon(partButton("yok"));
      vi.runAllTimers();
      expect(got).toEqual(["sıradaki", "go"]);
    } finally {
      vi.useRealTimers();
    }
  });
});
