/** Kaydedilen koşu: eski sürümden kalan ya da bozulmuş kayıt oyunu çökertmez (src/lib/game/saved.ts). */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import Game from "@/components/game/Game";
import { I18nProvider } from "@/i18n/context";
import { tTr } from "@/i18n/core";
import { loadCatalog } from "@/lib/catalog/load";
import { linkSources } from "@/lib/game/levels/sources";
import { scenarioOf, newRun, reduceRun, type Action, type Run } from "@/lib/game/run";
import { OLDEST_SAVE, openSave, SAVE_VERSION, toSave, type Opened, type Scene } from "@/lib/game/saved";
import { improve } from "./autoplay";
import { playRun } from "./arena/kit";
/** `origin/main` (0d9c459) kodunun gerçekten kaydettiği beş `blog` koşusu: sürüm numarası, `answered` ve `dial` yok. */
import old from "./fixtures/saved-main.json";

const sources = linkSources(loadCatalog().resources, tTr);
const screen = vi.hoisted(() => ({ now: null as unknown }));
vi.mock("@/components/game/useRun", () => ({
  useRun: () => ({ ...(screen.now as object), dispatch: () => {}, start: () => {}, restart: () => {}, setScene: () => {}, setAcked: () => {} }),
}));
vi.mock("next/image", () => ({ default: () => null }));
/** Kaydı oyunun kendi ekranında çizer. */
const draw = (now: Opened) => {
  screen.now = now;
  return renderToStaticMarkup(createElement(I18nProvider, { lang: "tr" } as unknown as Parameters<typeof I18nProvider>[0], createElement(Game, { sources })));
};

const copy = <V>(x: V): V => JSON.parse(JSON.stringify(x));
const go = (r: Run, ...a: Action[]) => a.reduce((x, y) => reduceRun(x, y), r);
const saved = (run: Run, scene: Scene = null) => copy(toSave({ run, scene, acked: [] }));

/** Bugünkü kodun kayıtları: ayarı, sorusu ve bölüm kartı olan bölüm. */
function weather(): Record<string, unknown> {
  const steps = playRun("weather-api", [{ go: 1, sqlite: 1 }, { cdn: 1 }, { redis: 1 }, {}, {}]);
  const [first, second] = steps.map((s) => s.run);
  const answered = go(second, { type: "answer", choice: 0 });
  const cards = go(answered, { type: "continue" });
  const full = { ...cards, offer: ["stale", "funding"] };
  return {
    cards: saved(first), question: saved(second), answered: saved(answered), build: saved(go(full, { type: "pick", card: "stale" }, { type: "select", id: "cdn-1" })),
    won: saved(steps.at(-1)!.run, "debrief"),
  };
}
const today = weather();
const all: [string, unknown][] = [...Object.entries(old).map(([k, v]) => [`main ${k}`, v] as [string, unknown]), ...Object.entries(today).map(([k, v]) => [`weather-api ${k}`, v] as [string, unknown])];

describe("origin/main kaydı", () => {
  it.each(Object.entries(old))("%s: kaldığı yerden açılır, eksikler doldurulur", (_, raw) => {
    const now = openSave(raw, tTr)!;
    const { notice, ...kept } = raw.run;
    expect(notice === null || typeof notice === "object").toBe(true);
    expect(now.run).toMatchObject({ ...kept, history: kept.history.map((h) => ({ latencyMs: h.latencyMs, survived: h.survived })), answered: {}, dial: "", notice: null });
    expect(draw(now)).toContain("Kişisel Blog");
  });
  it("kart ekranı hibe sunucunun kuralını ve gelecek türü söyler", () => {
    const screen = draw(openSave(old.cards, tTr)!);
    expect(screen).toContain("Satın alınan en güçlü sunucunun aynısı ücretsiz gelir. Hiç yoksa Node.js gelir.");
    expect(screen).toContain("Node.js sunucu gelir; bağlayınca işe yarar.");
  });
  it("açılan koşu oynanmaya devam eder", () => {
    let { run } = openSave(old.second, tTr)!;
    for (let i = 0; i < 20 && run.phase !== "won" && run.phase !== "lost"; i++)
      run = run.phase === "question" ? go(run, { type: "continue" }) : run.phase === "cards" ? go(run, { type: "pick", card: run.offer[0] }) : go(improve(run), { type: "test" });
    expect(run.history.length).toBeGreaterThan(1);
    expect(["won", "lost"]).toContain(run.phase);
  });
});

describe("bozuk kayıt", () => {
  type Path = (string | number)[];
  const pathsOf = (x: unknown, at: Path = []): Path[] =>
    typeof x !== "object" || x === null ? [] : (Array.isArray(x) ? x.map((_, i) => i) : Object.keys(x)).filter((k) => k !== "history" && k !== "notice").flatMap((k) => [[...at, k], ...pathsOf((x as Record<string | number, unknown>)[k], [...at, k])]);
  const change = (x: unknown, path: Path, value: unknown): unknown => {
    const out = copy(x) as Record<string | number, unknown>;
    const parent = path.slice(0, -1).reduce((o, k) => o[k] as Record<string | number, unknown>, out);
    const key = path.at(-1)!;
    if (value !== undefined) parent[key] = value;
    else if (Array.isArray(parent)) parent.splice(key as number, 1);
    else delete parent[key];
    return copy(out);
  };
  const BAD = [undefined, null, "?", "constructor", "kong", -1, 0.5, 99, true, {}, [], [null], [[]]];

  it.each(all)("%s: hangi alan eksik ya da bozuk olursa olsun oyun açılır", (name, raw) => {
    const seen = new Set<string>();
    const paths = pathsOf(raw);
    expect(paths.length).toBeGreaterThan(40);
    for (const path of paths)
      for (const value of BAD) {
        const at = `${name}: ${path.join(".")} = ${JSON.stringify(value)}`;
        const now = openSave(change(raw, path, value), tTr); // hata verirse sınama düşer
        if (!now) continue; // bölüm listesi
        const key = JSON.stringify(now);
        if (seen.has(key)) continue;
        seen.add(key);
        let html = "";
        expect(() => (html = draw(now)), at).not.toThrow();
        expect(html, at).not.toMatch(/NaN|undefined|\[object/);
        // Oynanabilir de olmalı: sıradaki hamle hata vermez.
        const { run } = now;
        expect(() => (run.phase === "build" ? go(run, { type: "test" }) : run.phase === "cards" ? go(run, { type: "pick", card: run.offer[0] }) : run), at).not.toThrow();
      }
    expect(seen.size).toBeGreaterThan(1);
  }, 60_000);

  const run = (raw: unknown, ...fields: string[]) => {
    const out = copy(raw) as { run: Record<string, unknown> };
    for (const f of fields) delete out.run[f];
    return openSave(out, tTr)?.run;
  };
  it("güvenli değeri olan eksik doldurulur: kartlar, değiştiriciler, ayar ve teklif koşudan yeniden hesaplanır", () => {
    const cards = openSave(old.cards, tTr)!.run;
    expect(run(old.cards, "offer", "mods", "picked", "selection", "view", "history")).toEqual({ ...cards, selection: null, view: "2d" });
    const second = openSave(old.lost, tTr)!.run;
    expect(second.picked.length).toBeGreaterThan(1);
    expect(run(old.lost, "mods")).toEqual(second);
    const build = openSave(today.build, tTr)!.run;
    expect(build.mods.cards).toEqual(["stale"]);
    expect(run(today.build, "mods", "history")).toEqual(build);
  });
  it("artık sunulmayan kart: onu almış koşu etkisiyle açılır ve sürer, bekleyen teklifte yerine başka kart gelir", () => {
    const { picked, mods } = old.second.run;
    const taken = openSave({ ...old.second, run: { ...old.second.run, picked: ["lbTune"], mods: { ...mods, lbMsCut: 4, lbBonus: 150 } } }, tTr)!;
    expect(picked).toHaveLength(1);
    expect([taken.run.picked, taken.run.mods.lbMsCut, taken.run.mods.lbBonus]).toEqual([["lbTune"], 4, 150]);
    expect(run({ ...old.second, run: { ...old.second.run, picked: ["lbTune"] } }, "mods")!.mods).toMatchObject({ lbMsCut: 4, lbBonus: 150 });
    expect(draw(taken)).toContain("Kişisel Blog");
    expect(go(improve(taken.run), { type: "test" }).history).toHaveLength(2);
    const waiting = openSave({ ...old.cards, run: { ...old.cards.run, offer: ["funding", "lbTune", "dbTune"] } }, tTr)!.run;
    expect(new Set(waiting.offer).size).toBe(3);
    expect(waiting.offer).not.toContain("lbTune");
  });
  it("uydurulamayan eksikte oyun bölüm listesinden başlar", () => {
    for (const f of ["scenario", "phase", "seed", "waveIndex", "budget", "spent", "earned", "board", "tested", "picked"]) expect(run(old.lost, f), f).toBeUndefined();
    const { waves } = scenarioOf(newRun(1, "2d", "blog"));
    for (const waveIndex of [waves.length, waves.length + 5]) expect(openSave({ ...old.build, run: { ...old.build.run, waveIndex } }, tTr)).toBeNull();
    const second = old.second.run;
    const { nodes, links } = second.board;
    const bad = {
      "tanınmayan aşama": { phase: "?" },
      "tanınmayan kart": { picked: ["yok"] },
      "eksik dalga kaydı": { tested: [] },
      "fazla dalga kaydı": { tested: [...second.tested, ...second.tested] },
      "istemcisiz tahta": { board: { nodes: nodes.filter((n) => n.kind !== "client"), links: [] } },
      "tanınmayan parça": { board: { nodes: [...nodes, { ...nodes[1], id: "yok-1", kind: "yok", at: [6, 0] }], links } },
      "olmayan parçaya bağlantı": { board: { nodes, links: [...links, { from: "client", to: "yok-1" }] } },
    };
    expect(openSave(old.second, tTr)).not.toBeNull();
    for (const [name, x] of Object.entries(bad)) expect(openSave({ ...old.second, run: { ...second, ...x } }, tTr), name).toBeNull();
    // İlk dalgada karşılaştırılacak sonuç yoktur; istemcisiz tahta orada da açılmaz.
    expect(openSave({ ...old.build, run: { ...old.build.run, board: { nodes: [], links: [] } } }, tTr)).toBeNull();
    for (const raw of [null, undefined, 1, "x", [], {}, { run: null }, { run: [] }]) expect(openSave(raw, tTr)).toBeNull();
  });
  it("sonucu bugünkü kurallarla tutmayan koşu açılmaz", () => {
    expect(openSave({ ...old.lost, run: { ...old.lost.run, phase: "cards" } }, tTr)).toBeNull();
    expect(openSave({ ...old.cards, run: { ...old.cards.run, phase: "lost" } }, tTr)).toBeNull();
  });
  it("tanınmayan sürüm açılmaz; bugünkü kayıt sürümünü taşır", () => {
    const now = today.build as Record<string, unknown>;
    expect(now.v).toBe(SAVE_VERSION);
    expect(openSave(now, tTr)).not.toBeNull();
    for (const v of [SAVE_VERSION + 1, OLDEST_SAVE - 1, "1"]) expect(openSave({ ...now, v }, tTr), String(v)).toBeNull();
  });
  it("kayıt bozulmadıysa hiçbir şey değişmez", () => {
    for (const [name, raw] of Object.entries(today)) {
      const { v, ...rest } = raw as Record<string, unknown> & { run: Run };
      expect(v).toBe(SAVE_VERSION);
      const back = copy(openSave(raw, tTr)) as unknown as { run: Run };
      expect({ ...back, run: { ...back.run, notice: null } }, name).toEqual({ ...rest, run: { ...rest.run, notice: null } });
    }
  });
});

describe("bitiş ekranı", () => {
  const link = (id: string) => `href="${sources[id].read[0].url.replaceAll("&", "&amp;")}"`;
  it("kazanınca da kaybedince de bölümün kaynakları görünür, oyun sürerken görünmez", () => {
    const { run } = openSave(today.won, tTr)!;
    expect(draw({ run, scene: null, acked: [] })).toContain(link("weather-api"));
    expect(draw({ run: { ...run, phase: "lost" }, scene: null, acked: [] })).toContain(link("weather-api"));
    expect(draw(openSave(today.build, tTr)!)).not.toContain(link("weather-api"));
  });
});
