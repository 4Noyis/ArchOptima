import { describe, expect, it } from "vitest";
import { makeT, tTr } from "@/i18n/core";
import { en } from "@/i18n/en";
import { wholeRate } from "@/components/game/levelInfo";
import { analyze, canConnect, type Board } from "@/lib/game/board";
import { cardOffer, eligibleCards, type CardId } from "@/lib/game/cards";
import { SPECS, type ComponentKind } from "@/lib/game/components";
import { level as built } from "@/lib/game/levels/supply-chain";
import { starsOf } from "@/lib/game/levels/stars";
import type { Build, RunFacts } from "@/lib/game/levels/types";
import { autoWire } from "@/lib/game/levels/wiring";
import { newRun, reduceRun, type Action, type Run } from "@/lib/game/run";
import { boardOf, checkLevel, designOf, finalBuild, forecastOf, playRun, SEEDS, simulateOf } from "./kit";

checkLevel(built);

/** Beklenen sayılar elle hesaplandı: docs/arena/levels/21-supply-chain.md → "Load model". */
const level = built!;
const id = level.id;
const { run, loses } = designOf(id);
const after = (w: number): Build => finalBuild(id, run.slice(0, w));
type Setup = Parameters<typeof forecastOf>[3];
const at = (wave: number, build: Build = after(wave), setup: Setup = {}) => forecastOf(id, boardOf(id, build), wave, setup);
const util = (wave: number, part: string, build?: Build, setup?: Setup) => at(wave, build, setup).loads[part].util;
const WAVES = [1, 2, 3, 4, 5, 6];
const GATES = ["sast", "sca", "image-scan", "isolated-runner", "signer", "admission"] as const;

describe("Güvenilir Boru Hattı: yük", () => {
  it("son dalgada her kapı her değişikliği görür; tarayıcılar önbellek sayesinde %55'ini", () => {
    const { loads } = at(6);
    const expected: [string, number][] = [
      ["secret-scan-1", 50.4 / 2 / 60], ["isolated-runner-1", 50.4 / 2 / 40], ["signer-1", 50.4 / 100], ["admission-1", 50.4 / 100],
      ["sast-1", (50.4 * 0.55) / 2 / 25], ["sca-1", (50.4 * 0.55) / 40], ["image-scan-1", (50.4 * 0.55) / 2 / 35],
    ];
    expect(expected.map(([part]) => [part, loads[part].util])).toEqual(expected.map(([part, u]) => [part, expect.closeTo(u, 5)]));
  });
  it("önbellek yoksa tarayıcılar bütün değişiklikleri baştan tarar; öteki kapılar için fark etmez", () => {
    const none = { ...after(3), redis: 0 };
    expect([util(3, "sast-1", none), util(3, "sca-1", none), util(3, "image-scan-1", none)]).toEqual([24.2 / 25, 24.2 / 40, 24.2 / 35].map((x) => expect.closeTo(x, 5)));
    expect(util(3, "secret-scan-1", none)).toBeCloseTo(24.2 / 60, 5);
  });
  it("Redis'e her tarayıcı bir kez sorar", () => {
    expect([3, 6].map((w) => util(w, "redis-1"))).toEqual([(24.2 * 3) / 600, (50.4 * 3) / 600].map((x) => expect.closeTo(x, 5)));
    expect(util(3, "redis-1", { ...after(3), sast: 0 })).toBeCloseTo((24.2 * 2) / 600, 5);
  });
  it("gecikme, geçilen kapıların toplamıdır: çıkarılan her kapı en az kendi süresini kazandırır", () => {
    for (const gate of GATES) expect(at(6).latencyMs - at(6, { ...after(6), [gate]: 0 }).latencyMs, gate).toBeGreaterThanOrEqual(SPECS[gate].baseMs!);
  });
});

describe("Güvenilir Boru Hattı: ayar", () => {
  const lost = (dial: string) => WAVES.filter((w) => SEEDS.every((seed) => !simulateOf(id, boardOf(id, after(w)), w, seed, { dial }).survived));
  it("yalnız rapor her dalgayı, her bulguyu durdurmak 4. dalgadan sonrasını kaybettirir", () => {
    expect(level.dial).toMatchObject({ on: "secret-scan", initial: "report" });
    expect([lost("report"), lost("all"), lost("serious")]).toEqual([WAVES, [4, 5, 6], []]);
    expect(WAVES.map((w) => at(w, after(w), { dial: "report" }).broken)).toEqual(WAVES.map(() => [1]));
  });
  it("her bulguyu durdurmak bütün kapıların yükünü %25 artırır, kural bozmaz", () => {
    const calm = at(6);
    const strict = at(6, after(6), { dial: "all" });
    for (const [part, { util: u }] of Object.entries(calm.loads)) expect(strict.loads[part].util, part).toBeCloseTo(part === "client" ? u : u * 1.25, 5);
    expect(strict.broken).toEqual([]);
  });
});

describe("Güvenilir Boru Hattı: kurallar", () => {
  const without = (wave: number, ...kinds: ComponentKind[]) => at(wave, { ...after(wave), ...Object.fromEntries(kinds.map((k) => [k, 0])) }).broken;
  it("her saldırıyı kendi kapısı durdurur; kapı sonraki dalgalarda da yerinde kalmalı", () => {
    const broken = (kind: ComponentKind) => WAVES.flatMap((w) => ((after(w)[kind] ?? 0) ? [without(w, kind)] : []));
    expect(Object.fromEntries(GATES.map((k) => [k, broken(k)]))).toEqual({
      sca: [[2, 3], [4], [6], [8], [10]], "image-scan": [[3], [4], [6, 7], [8, 9], [10]], sast: [[5], [6], [8], [10]],
      "isolated-runner": [[7], [8], [10]], admission: [[9], [10]], signer: [[9], [10]],
    });
    expect(level.rules.every((r) => r.damage === "unsafe")).toBe(true);
  });
  it("sır tarayıcı her dalgada aranır; onsuz ötekiler de çalışmaz", () => {
    const first = { nodes: boardOf(id, { "secret-scan": 1, sca: 1, "image-scan": 1 }).nodes, links: [{ from: "client", to: "sca-1" }], level: id } as Board;
    expect(analyze(first).idle).toEqual(["secret-scan-1", "sca-1", "image-scan-1"]);
  });
  it("yoğun günde yavaş kapılar çıkarılarak kazanılamaz", () => {
    const fast = at(6, { "secret-scan": 2, signer: 1, admission: 1 });
    expect(fast.latencyMs).toBeLessThan(level.data.latencyGoalMs);
    expect([fast.broken, fast.survived]).toEqual([[10], false]);
  });
  it("özellik bayrakları ve yeşil ortam hiçbir kapının yerini tutmaz", () => {
    const traps: Build = { "feature-flags": 1, "green-env": 1 };
    for (const w of WAVES) {
      expect(at(w, { ...after(w), ...traps }).latencyMs, `${w}`).toBe(at(w).latencyMs);
      expect(at(w, { "secret-scan": 1, ...traps }).broken, `${w}`).toEqual(at(w, { "secret-scan": 1 }).broken);
    }
  });
});

/** Örnek kurulumun parçaları, yalnız verilen bağlantılarla. */
const wired = (wave: number, ...links: [string, string][]): Board => linked(wave, ...links, ["sast-1", "redis-1"], ["sca-1", "redis-1"], ["image-scan-1", "redis-1"]);
const linked = (wave: number, ...links: [string, string][]): Board =>
  links.reduce<Board>((b, [from, to]) => {
    expect(canConnect(b, from, to), `${from} > ${to}`).toEqual({ ok: true });
    return { ...b, links: [...b.links, { from, to }] };
  }, { ...boardOf(id, Object.fromEntries(Object.keys(after(wave)).map((k) => [k, 1]))), links: [] });
const START: [string, string][] = [["client", "secret-scan-1"], ["secret-scan-1", "sast-1"], ["sast-1", "sca-1"]];
const idle = (b: Board) => analyze(b).idle;
/** Tahtadaki zincir: bağlantıların sırayla uğradığı kapı türleri. */
const chainOf = (b: Board) => {
  const kind = (key: string) => b.nodes.find((n) => n.id === key)!.kind;
  const steps = new Set(b.links.map((l) => `${kind(l.from)}>${kind(l.to)}`));
  const chain: ComponentKind[] = ["client"];
  for (let next: ComponentKind | undefined = "client"; next; ) {
    const from: ComponentKind = next;
    const to: ComponentKind[] = [...new Set(b.nodes.map((n) => n.kind))].filter((k) => k !== "redis" && steps.has(`${from}>${k}`));
    expect(to.length, from).toBeLessThan(2);
    chain.push(...to);
    next = to[0];
  }
  return chain;
};
const brokenIn = (wave: number, b: Board) => forecastOf(id, b, wave).broken;

describe("Güvenilir Boru Hattı: sıra", () => {
  const full: [string, string][] = [...START, ["sca-1", "isolated-runner-1"], ["isolated-runner-1", "image-scan-1"], ["image-scan-1", "signer-1"], ["signer-1", "admission-1"]];
  it("tasarımdaki sıra çalışır; SAST ile SCA yer değiştirebilir", () => {
    expect([idle(wired(5, ...full)), brokenIn(5, wired(5, ...full))]).toEqual([[], []]);
    const swapped = wired(5, ["client", "secret-scan-1"], ["secret-scan-1", "sca-1"], ["sca-1", "sast-1"], ["sast-1", "isolated-runner-1"], ...full.slice(4));
    expect([idle(swapped), brokenIn(5, swapped)]).toEqual([[], []]);
  });
  it("hazır bağlanan kapılar zincirin gerçek sırasına dizilir, mağazadaki sıra ne olursa olsun", () => {
    const chain = ["client", "secret-scan", "sast", "sca", "isolated-runner", "image-scan", "signer", "admission"];
    const last = after(6);
    expect(chainOf(boardOf(id, last))).toEqual(chain);
    for (const gone of ["sast", "sca", "image-scan", "signer"] as const) expect(chainOf(boardOf(id, { ...last, [gone]: 0 })), gone).toEqual(chain.filter((k) => k !== gone));
    const { catalog } = level.data;
    try {
      level.data.catalog = [...catalog].reverse();
      expect(chainOf(boardOf(id, last)).filter((k) => k !== "sast" && k !== "sca")).toEqual(chain.filter((k) => k !== "sast" && k !== "sca"));
    } finally {
      level.data.catalog = catalog;
    }
  });
  it("derlenen imaj taramaya gitmiyorsa yalıtılmış ortam sayılmaz", () => {
    const aside = wired(4, ...START, ["sca-1", "image-scan-1"], ["sca-1", "isolated-runner-1"]);
    expect([idle(aside), brokenIn(4, aside)]).toEqual([["isolated-runner-1"], [7]]);
    expect(analyze(aside).issues.map((i) => i.text)).toEqual([expect.stringContaining("İmaj taraması")]);
  });
  it("imzadan önce duran kabul politikasının bakacağı imza yoktur", () => {
    const early = wired(5, ...full.slice(0, 5), ["image-scan-1", "admission-1"], ["admission-1", "signer-1"]);
    expect([idle(early), brokenIn(5, early)]).toEqual([["admission-1", "signer-1"], [9]]);
    expect(level.rules[9].hint).toMatch(/bir İmzalayıcının arkasına Kabul politikası gerek\.$/); // politika tahtadayken de doğru öneri
  });
  it("kabul politikası yalnız imzalayıcının arkasında sayılır", () => {
    for (const from of ["image-scan-1", "isolated-runner-1", "sca-1", "sast-1", "secret-scan-1"]) {
      const b = wired(5, ...full.slice(0, 6), [from, "admission-1"]);
      expect([idle(b), brokenIn(5, b)], from).toEqual([["admission-1"], [9]]);
    }
  });
  it("Redis yalnız tarayıcılara yarar ve onu kullanan her tarayıcının kendi bağlantısı olmalı", () => {
    const chain: [string, string][] = [["client", "secret-scan-1"], ["secret-scan-1", "sast-1"], ["sast-1", "sca-1"], ["sca-1", "image-scan-1"]];
    const scan = linked(3, ...chain, ["secret-scan-1", "redis-1"]);
    expect(idle(scan)).toEqual(["redis-1"]);
    expect(forecastOf(id, scan, 3).loads["sast-1"].util).toBeCloseTo(24.2 / 25, 5);
    const scanners = ["sast-1", "sca-1", "image-scan-1"];
    const asked = (b: Board, t = tTr) => analyze(b, t).issues.filter((i) => i.level === "error").map((i) => [i.nodes, i.text]);
    for (const only of scanners) expect(asked(linked(3, ...chain, [only, "redis-1"])).flatMap(([nodes]) => nodes).sort(), only).toEqual(scanners.filter((s) => s !== only).sort());
    // Sır tarayıcının bağlantısı ne iş görür ne de örnek gösterilir.
    const two = linked(3, ...chain, ["secret-scan-1", "redis-1"], ["sast-1", "redis-1"], ["image-scan-1", "redis-1"]);
    expect(asked(two)).toEqual([[["sca-1"], expect.stringMatching(/^Bağımlılık taraması \(SCA\), Redis parçasına bağlı değil: (Statik kod analizi \(SAST\)|İmaj taraması) eski sonuçlara bakar, .* → Redis bağlantısını da çizin\.$/)]]);
    expect(asked(two, makeT(en))).toEqual([[["sca-1"], expect.stringMatching(/^Dependency scan \(SCA\) is not connected to Redis: .* looks up old results, .* Draw .* → Redis as well\.$/)]]);
    expect(asked(linked(3, ...chain, ...scanners.map((s): [string, string] => [s, "redis-1"])))).toEqual([]);
    expect(asked(linked(3, ...chain))).toEqual([]); // Redis hiç kullanılmıyorsa hata değil, boşta parça
  });
  it("ikinci SAST da Redis'e bağlanır; yanındaki SCA'nın bağlantısı ona yetmez", () => {
    const board = boardOf(id, after(4));
    const cut = { ...board, links: board.links.filter((l) => !(l.from === "sast-2" && l.to === "redis-1")) };
    expect(analyze(board).valid).toBe(true);
    expect(analyze(cut).issues.map((i) => [i.level, i.nodes])).toEqual([["error", ["sast-2"]]]);
  });
});

describe("Güvenilir Boru Hattı: kartlar ve yıldızlar", () => {
  const CARDS_OF = level.cards.map((c) => c.id);
  /** Kartların bütün alt kümeleri; boş küme de içinde. */
  const HANDS = CARDS_OF.reduce<string[][]>((all, c) => [...all, ...all.map((hand) => [...hand, c])], [[]]);

  it("her yük kartı yalnız kendi tarayıcısının yükünü azaltır, metninde yazdığı kadar", () => {
    const parts = Object.keys(at(6).loads).filter((p) => p !== "client");
    const share = (card: string) => Object.fromEntries(parts.map((p) => [p, util(6, p, after(6), { cards: [card] }) / util(6, p)]).filter(([, x]) => Math.abs((x as number) - 1) > 1e-9));
    const [half, by30, by15] = [0.5, 0.7, 0.85].map((x) => expect.closeTo(x, 5));
    expect(CARDS_OF.map((c) => [c, share(c)])).toEqual([
      ["pinned-versions", { "sca-1": by30 }], ["trusted-base", { "image-scan-1": half, "image-scan-2": half }], ["early-check", { "secret-scan-1": by30, "secret-scan-2": by30 }],
      ["security-rules", { "sast-1": by15, "sast-2": by15 }], ["warm-machines", {}],
    ]);
    expect(level.cards.map((c) => c.benefit.match(/%\d+|yarı/)?.[0])).toEqual(["%30", "yarı", "%30", "%15", "yarı"]);
  });
  it("Hazır bekleyen makineler, derleme ortamındaki beklemeyi yarıya indirir", () => {
    for (const w of [4, 5, 6]) {
      const wait = at(w).latencyMs - at(w, { ...after(w), "isolated-runner": 0 }).latencyMs;
      const saved = at(w).latencyMs - at(w, after(w), { cards: ["warm-machines"] }).latencyMs;
      expect(Math.abs(saved - wait / 2), `dalga ${w}: ${wait} ms beklemeden ${saved} ms`).toBeLessThanOrEqual(1); // yuvarlama
    }
  });
  it("sonradan eklenen üç kart “Her bulguyu durdur” ayarında işe yaramaz, metinleri bunu söyler; ötekiler ayara bakmaz", () => {
    const strict = (cards: string[]) => at(6, after(6), { cards, dial: "all" }).latencyMs;
    const idle = CARDS_OF.filter((c) => strict([c]) === strict([]));
    expect(idle).toEqual(["early-check", "security-rules", "warm-machines"]);
    const all = level.dial!.options.find((o) => o.id === "all")!.label;
    expect(level.cards.filter((c) => c.tradeoff.includes(`“${all}”`)).map((c) => c.id)).toEqual(idle);
  });
  it("her kart gecikmeyi azaltır; hiçbiri bir kapının yerini tutmaz", () => {
    for (const c of CARDS_OF) expect(at(6, after(6), { cards: [c] }).latencyMs, c).toBeLessThan(at(6).latencyMs);
    for (const w of WAVES)
      for (const gate of GATES) if (after(w)[gate]) expect(at(w, { ...after(w), [gate]: 0 }, { cards: CARDS_OF }).survived, `${gate} ${w}`).toBe(false);
  });

  /** Kuralların istediği en az parça: geçen her tahtada bunlar vardır, yani sunulan kart bundan az olamaz. */
  const LEAST: Build[] = WAVES.map((w) => Object.fromEntries(Object.keys(after(w)).filter((k) => k !== "redis").map((k) => [k, 1])));
  it("hangi sırayla seçilirse seçilsin her çekilişte en az iki kart gelir, ilk dördünde üç", () => {
    for (const [name, boards] of [["örnek", WAVES.map(after)], ["en az", LEAST]] as const)
      for (const seed of SEEDS) {
        const fewest = [9, 9, 9, 9, 9];
        const draw = (w: number, picked: string[]) => {
          if (w > 5) return;
          const offer = cardOffer(boardOf(id, boards[w - 1]), picked, w - 1, seed);
          fewest[w - 1] = Math.min(fewest[w - 1], offer.length);
          for (const card of offer) draw(w + 1, [...picked, card]);
        };
        draw(1, []);
        expect(fewest, `${name}, tohum ${seed}`).toEqual([3, 3, 3, 3, 2]);
      }
  });
  it("oyunun kendi teklifleri de öyle; hep bölüm kartı alan da kazanır", () => {
    for (const seed of SEEDS) {
      const offers = WAVES.slice(0, 5).reduce<string[][]>((all, w) => {
        const picked = all.map((offer) => offer.find((c) => CARDS_OF.includes(c))!);
        return [...all, cardOffer(boardOf(id, after(w)), picked, w - 1, seed)];
      }, []);
      const picks = offers.map((offer) => offer.find((c) => CARDS_OF.includes(c))!);
      const steps = playRun(id, run, seed, picks);
      expect(steps.slice(0, 5).map((s) => s.run.offer), `tohum ${seed}`).toEqual(offers);
      expect([...picks].sort(), `tohum ${seed}`).toEqual([...CARDS_OF].sort());
      expect(steps.at(-1)!.run.phase, `tohum ${seed}`).toBe("won");
    }
  });
  it("kart, parçası tahtaya gelince sunulur; ilk üçü hemen", () => {
    const own = (build: Build) => eligibleCards(boardOf(id, build), []).filter((c) => CARDS_OF.includes(c));
    const [early, all] = [CARDS_OF.slice(0, 3), CARDS_OF];
    expect(WAVES.map((w) => own(after(w)))).toEqual([early, early, CARDS_OF.slice(0, 4), all, all, all]);
    expect(level.cards.map((c) => [c.needs, c.prerequisite])).toEqual([
      ...early.map(() => [undefined, "Yok"]), [["sast"], "Tahtada Statik kod analizi (SAST)"], [["isolated-runner"], "Tahtada Yalıtılmış derleme ortamı"],
    ]);
  });
  it("belgedeki yanlış planlar hangi kartlarla olursa olsun kaybeder", () => {
    for (const cards of HANDS) {
      for (const l of loses) expect(at(l.wave, l.build, { cards }).broken, `${l.name}: ${cards}`).not.toEqual([]); // kural bozuk: hiçbir tohum kurtarmaz
      expect(at(1, after(1), { cards, dial: "report" }).broken, `yalnız rapor: ${cards}`).toEqual([1]);
      const strict = boardOf(id, after(4));
      for (const seed of SEEDS) expect(simulateOf(id, strict, 4, seed, { cards, dial: "all" }).survived, `her bulguyu durdur, tohum ${seed}: ${cards}`).toBe(false);
    }
  });

  it("“Her bulguyu durdur” kartlarla kazandırsa bile ikinci yıldızı getirmez", () => {
    // Sınırın içinde kalan en dayanıklı plan (test ajanının aramasından), oyunun kendi kart teklifleriyle; en çok işe yarayan kart önce.
    const plan: Build[] = [{ "secret-scan": 1 }, { sca: 1, "image-scan": 1 }, { sast: 1, redis: 1 }, { "isolated-runner": 2 }, { sast: 1, signer: 1, admission: 1 }, { "secret-scan": 1, "image-scan": 1 }];
    const best = ["security-rules", "trusted-base", "pinned-versions", "early-check", "warm-machines", "funding"] as CardId[];
    const go = (r: Run, ...actions: Action[]) => actions.reduce(reduceRun, r);
    for (let seed = 1; seed <= 60; seed++) {
      let r = go(newRun(seed), { type: "start", scenario: id });
      for (const step of plan) {
        for (const [kind, n] of Object.entries(step) as [ComponentKind, number][]) for (let i = 0; i < n; i++) r = go(r, { type: "place", kind });
        r = go({ ...r, board: autoWire(level, r.board) }, { type: "dial", option: "all" }, { type: "test" });
        if (r.phase === "question") r = go(r, { type: "continue" });
        if (r.phase !== "cards") break;
        r = go(r, { type: "pick", card: best.find((c) => r.offer.includes(c))! });
      }
      expect(r.phase === "won" && starsOf(r)![1], `tohum ${seed}`).toBe(false);
    }
  });

  const third = (history: RunFacts["history"]) => level.stars.third.ok({ spent: 0, history, rightAnswers: 0, cards: [], dial: "", n: () => 0 });
  it("üçüncü yıldız kartsız $285 ister; örnek kurulum iki kartla $265'e alır", () => {
    const quick: Build[] = [run[0], run[1], run[2], { "isolated-runner": 2, "image-scan": 1 }, { sast: 1, signer: 1, admission: 1 }, { "secret-scan": 1, sca: 1 }];
    const cards = [[], [], ["pinned-versions"], ["pinned-versions", "trusted-base"], ["pinned-versions", "trusted-base"], ["pinned-versions", "trusted-base"]];
    for (const seed of SEEDS) {
      expect(third(playRun(id, run, seed).at(-1)!.run.history), `kartsız örnek ${seed}`).toBe(false);
      const end = playRun(id, quick, seed).at(-1)!.run;
      expect([end.phase, third(end.history), end.spent], `${seed}`).toEqual(["won", true, 285]);
      expect(third(WAVES.map((w) => simulateOf(id, boardOf(id, after(w)), w, seed, { cards: cards[w - 1] }))), `kartlı örnek ${seed}`).toBe(true);
    }
    const [slow] = playRun(id, run).at(-1)!.run.history;
    expect([third([{ ...slow, latencyMs: 420 }]), third([{ ...slow, latencyMs: 421 }])]).toEqual([true, false]);
  });
  it("ikinci yıldızın sınırı örnek kurulumun fiyatı", () => expect(level.stars.spent).toBe(playRun(id, run).at(-1)!.run.spent));
  it("en doğal ilk alım, bütçenin gerisini sonraki dalgaya bırakır", () => {
    const [first] = playRun(id, run);
    expect([first.run.phase, first.run.budget]).toEqual(["cards", 60 - SPECS["secret-scan"].cost + 45]);
  });
});

it("Güvenilir Boru Hattı: giriş, son dalganın sayılarını ve ölçeği söyler", () => {
  const last = level.data.waves.at(-1)!;
  expect(level.story.intro[0].text).toContain(`saniyede ${wholeRate((last.requests / 10) * last.spike)} istek`);
  expect(level.story.intro[1].text).toContain("bir milisaniye, gerçek hatta bir saniye");
  expect(420 / 60).toBe(7);
});
