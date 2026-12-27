/**
 * Bölüm sınama takımı. Yazılan her bölüm, tasarım dosyasıyla (docs/arena/levels) ve gerçek motorla burada karşılaştırılır.
 *
 * Kullanım — tests/arena/<id>.test.ts:
 *
 *   import { describe, expect, it } from "vitest";
 *   import { level } from "../../src/lib/game/levels/video";
 *   import { boardOf, checkLevel, forecastOf } from "./kit";
 *
 *   checkLevel(level); // sayılar, mağaza, metinler, örnek kurulum (1–8. tohumlar), kaybeden kurulumlar, dil değişimi
 *
 *   describe("Video: bölüme özel", () => {
 *     it("her şeyi CDN'e koymak faturayı büyütür", () => {
 *       const f = forecastOf("video", boardOf("video", { cdn: 1, node: 1 }), 5, { dial: "all" });
 *       expect(f.bill).toBe(20);
 *     });
 *   });
 *
 * Bütün beklenen değerler tasarım dosyasından okunur: sayı değişecekse önce belge, sonra data/<id>.ts değişir; bu dosya değişmez.
 * Ayarı (dial) olan bölümde örnek kurulum, belgede ✔ ile işaretli seçenekle oynanır; seçenekler belgedeki sıradadır.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { en } from "../../src/i18n/en";
import { makeT } from "../../src/i18n/core";
import { analyze, byId, type Board } from "../../src/lib/game/board";
import { applyMods, CARDS, type CardId } from "../../src/lib/game/cards";
import { roleOf, SPECS, type ComponentKind } from "../../src/lib/game/components";
import { dialParts } from "../../src/lib/game/levels/dial";
import type { Build, LevelCard, LevelData, LevelDef, Sym } from "../../src/lib/game/levels/types";
import { starsOf } from "../../src/lib/game/levels/stars";
import { autoWire, buildBoard } from "../../src/lib/game/levels/wiring";
import { newRun, reduceRun, scenarioOf, type Action, type Run } from "../../src/lib/game/run";
import { scenarioById, type Tier } from "../../src/lib/game/scenario";
import { baseMods, forecast, simulate, type Mods, type WaveResult } from "../../src/lib/game/simulation";
import { checkpointAfter, storyOf, type Quiz } from "../../src/lib/game/story";

export const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8];
/** Belgedeki doluluk iki haneye, gecikme tam sayıya yuvarlanmıştır; pay yalnız bu yuvarlama içindir. */
export const TOLERANCE = { util: 0.0051, latency: 1 };

const DOCS = path.join(__dirname, "../../docs/arena");
const read = (file: string) => fs.readFileSync(path.join(DOCS, file), "utf8");
const TIERS: Record<string, Tier> = { easy: "kolay", medium: "orta", hard: "zor", expert: "uzman" };
/** Belgelerdeki araç adı → bileşen kimliği (docs/arena/catalog.md). */
const KIND_OF = new Map([...read("catalog.md").matchAll(/^\| ([^|]+?)(?: ◦)? \| `([a-z0-9-]+)` \| \$/gm)].map((m) => [m[1], m[2] as ComponentKind]));
const section = (text: string, title: string) => text.split(`\n## ${title}\n`)[1]?.split(/\n## /)[0] ?? "";
const buildOf = (text: string): Build => {
  const build: Build = {};
  for (const part of text.split(" + ")) {
    const [, count, name] = /^(?:(\d+)× )?(.+)$/.exec(part)!;
    const kind = KIND_OF.get(name);
    if (!kind) throw new Error(`docs/arena/catalog.md içinde "${name}" yok`);
    build[kind] = Number(count ?? 1);
  }
  return build;
};
const plus = (a: Build, b: Build = {}): Build => (Object.entries(b) as [ComponentKind, number][]).reduce((sum, [k, n]) => ({ ...sum, [k]: (sum[k] ?? 0) + n }), a);
type Asked = { lines: string[]; answers: string[][] };
const asked = (body: string): Asked => ({
  lines: [...body.matchAll(/^> (.+?) *$/gm)].map((m) => m[1]),
  answers: body.split("\n").filter((l) => /^\| (?!Answer|---)/.test(l)).map((l) => l.split("|").slice(1, 4).map((x) => x.trim())),
});

export type Row = { util: number; top: ComponentKind | "app"; latency: number; spent: number; available: number };
export type Losing = { name: string; build: Build; wave: number };
type DocWave = { requests: number; readShare: number; spike: number; reward: number; event: string; label: string } & Record<string, number | string>;
/** Belgedeki geçme kuralı. `kinds`: formülde adı geçen parçalar. */
export type DocRule = { wave: number; formula: string; kinds: ComponentKind[]; ok: (n: (kind: ComponentKind) => number, dial: string) => boolean };
/** `n(redis) and not n(cassandra)` ya da `dial != "1h"` biçimindeki formül. */
function ruleOf(wave: number, formula: string): DocRule {
  if (!/^(?:n\([a-z0-9-]+\)|dial|"[^"]*"|and|or|not|[<>=!]=|[<>+()\s]|\d+)+$/.test(formula)) throw new Error(`Okunamayan kural: ${formula}`);
  const word: Record<string, string> = { and: "&&", or: "||", not: "!" };
  const js = formula.replace(/n\(([a-z0-9-]+)\)|"[^"]*"|\b(?:and|or|not)\b/g, (part, kind?: string) => (kind ? `n("${kind}")` : (word[part] ?? part)));
  const run = new Function("n", "dial", `return !!(${js})`) as DocRule["ok"];
  return { wave, formula, kinds: [...new Set([...formula.matchAll(/n\(([a-z0-9-]+)\)/g)].map((m) => m[1] as ComponentKind))], ok: run };
}

export type Design = {
  id: string; number: number; tier: Tier; budget: number; latencyGoalMs: number; cacheHit: number; edgeShare: number; drainSeconds: number; prebuilt?: Build;
  catalog: { new: ComponentKind[]; known: ComponentKind[]; decoys: ComponentKind[] };
  waves: DocWave[];
  run: Build[];
  rows: Row[];
  loses: Losing[];
  rules: DocRule[];
  dial?: { title: string; options: string[]; best: number };
  spentGoal: number;
  entry: Asked;
  checkpoints: (Asked & { after: number })[];
  debrief?: Asked;
};

/** Bölümün tasarım dosyası. Kaybeden kurulumlar belgede yalnız satın alınanları sayar; hazır parçalar burada eklenir. */
export function designOf(id: string): Design {
  const file = fs.readdirSync(path.join(DOCS, "levels")).find((f) => f.slice(3) === `${id}.md`);
  if (!file) throw new Error(`docs/arena/levels altında ${id} yok`);
  const text = read(`levels/${file}`);
  const { referenceRun, tier, ...head } = parse(text.split("---")[1]);
  const reference = section(text, "Reference run");
  const questions = `\n${section(text, "Questions")}`;
  const question = (title: string) => questions.split(`\n### ${title}\n`)[1]?.split(/\n### /)[0];
  const dial = section(text, "Dial");
  const options = [...dial.matchAll(/^- (✔ )?\*\*(.+?)\*\*/gm)];
  return {
    ...head, tier: TIERS[tier],
    run: referenceRun,
    rows: [...reference.matchAll(/^\| \d+ \| .*? \| \$(\d+) \/ \$(\d+) \| (.+?) (\d+)% \| (\d+) ms \|/gm)].map((m) => ({ spent: Number(m[1]), available: Number(m[2]), top: m[3] === "Servers" ? "app" : KIND_OF.get(m[3])!, util: Number(m[4]) / 100, latency: Number(m[5]) })),
    loses: [...reference.matchAll(/^- \*\*(.+?)\*\* \((.+)\): fails in wave (\d+)/gm)].map((m) => ({ name: m[1], build: plus(buildOf(m[2]), head.prebuilt), wave: Number(m[3]) })),
    rules: [...(section(text, "Load model").split("**Pass rules.**")[1] ?? "").matchAll(/^- (?:Always|Wave (\d+)): .*\(`(.+)`\)$/gm)].map((m) => ruleOf(Number(m[1] ?? 0), m[2])),
    dial: options.length ? { title: /\*\*(.+?)\.\*\*/.exec(dial)![1], options: options.map((m) => m[2]), best: options.findIndex((m) => m[1]) } : undefined,
    spentGoal: Number(/^- ★★ .*?\$(\d+)/m.exec(text)![1]),
    entry: asked(question("Entry question")!),
    checkpoints: [...questions.matchAll(/\n### Checkpoint after wave (\d+)\n/g)].map((m) => ({ after: Number(m[1]), ...asked(question(`Checkpoint after wave ${m[1]}`)!) })),
    debrief: question("Debrief") ? asked(question("Debrief")!) : undefined,
  };
}

/* ---------------------------------- Oynatma ---------------------------------- */

const go = (r: Run, ...a: Action[]) => a.reduce(reduceRun, r);
const levelOfId = (id: string): LevelDef => {
  const { level } = scenarioById(id);
  if (!level || level.id !== id) throw new Error(`${id} dönüştürülmemiş: src/lib/game/levels/${id}.ts içinde level hâlâ null`);
  return level;
};
/** Belgede ✔ işaretli ayar seçeneğinin kimliği; ayarı olmayan bölümde "". */
export const bestDial = (id: string): string => levelOfId(id).dial?.options[designOf(id).dial?.best ?? 0]?.id ?? "";

/** Örnek kurulumun son hali: hazır parçalar ve bütün alımlar. */
export const finalBuild = (id: string, run: readonly Build[]): Build => run.reduce((sum, step) => plus(sum, step), { ...levelOfId(id).data.prebuilt });
/** Bütçeden bağımsız, kendiliğinden bağlanmış tahta. Hazır parçalar eklenmez: `build` bütün parçaları içerir. */
export const boardOf = (id: string, build: Build): Board => buildBoard(levelOfId(id), build);

type Setup = Partial<Mods>;
const modsOf = (id: string, setup: Setup = {}): Mods => {
  const { data } = levelOfId(id);
  return { ...baseMods(data.cacheHit), edgeShare: data.edgeShare, dial: bestDial(id), cards: [], ...setup };
};
/** Tohum sapması olmadan tahmin. `wave` 1'den başlar; `setup` ile ayar (dial), kartlar (cards) ya da kart etkileri verilir. */
export function forecastOf(id: string, board: Board, wave: number, setup?: Setup): WaveResult {
  const sc = scenarioById(id);
  const f = forecast(board, sc.waves[wave - 1], modsOf(id, setup), sc.latencyGoalMs);
  if (!f) throw new Error(`${id}: ${analyze(board).issues.map((i) => i.text).join(" ")}`);
  return f;
}
export function simulateOf(id: string, board: Board, wave: number, seed: number, setup?: Setup): WaveResult {
  const sc = scenarioById(id);
  return simulate(board, sc.waves[wave - 1], seed, modsOf(id, setup), { latencyGoalMs: sc.latencyGoalMs });
}

/** Parçaları gerçek parayla alır, tahtayı yeniden bağlar ve ayarı en iyi seçeneğe getirir. */
function buy(r: Run, build: Build): Run {
  const level = levelOfId(r.scenario);
  for (const [kind, count] of Object.entries(build) as [ComponentKind, number][])
    for (let i = 0; i < count; i++) {
      r = go(r, { type: "place", kind });
      expect(r.notice?.tone, `${r.scenario} dalga ${r.waveIndex + 1}, ${kind}: ${r.notice?.text}`).toBe("good");
    }
  r = { ...r, board: autoWire(level, r.board) };
  return level.dial ? go(r, { type: "dial", option: bestDial(r.scenario) }) : r;
}

export type Step = { run: Run; forecast: WaveResult };
/** Örnek kurulumu dalga dalga oynar: gerçek bütçe, soru ödülsüz. Kaybedince durur. `cards[i]`: (i + 1). dalgadan sonra alınan kart; verilmezse kartsız. */
export function playRun(id: string, build: readonly Build[], seed = 1, cards: readonly (CardId | undefined)[] = []): Step[] {
  const steps: Step[] = [];
  let r = go(newRun(seed), { type: "start", scenario: id });
  for (const step of build) {
    r = buy(r, step);
    const sc = scenarioOf(r);
    const f = forecast(r.board, sc.waves[r.waveIndex], r.mods, sc.latencyGoalMs);
    if (!f) throw new Error(`${id} dalga ${r.waveIndex + 1}: ${analyze(r.board).issues.map((i) => i.text).join(" ")}`);
    r = go(r, { type: "test" });
    steps.push({ run: r, forecast: f });
    if (r.phase === "lost" || r.phase === "won") break;
    const card = cards[r.waveIndex];
    r = card ? go({ ...r, phase: "cards", offer: [card] }, { type: "pick", card }) : { ...r, phase: "build", waveIndex: r.waveIndex + 1, offer: [] };
    expect(r.phase, `${id}: "${card}" alınamadı`).toBe("build");
  }
  return steps;
}

/**
 * Kart, oyuncunun fark edeceği bir şey yapıyor mu? Para ve bedava parça sayılır. Ötekiler 2. dalgadan sonra, örnek kurulumun her halinde ve
 * kaybeden kurulumlarda denenir: en dolu parça en az 1 puan ya da gecikme en az 3 ms oynamalı, ya da bir kural ya da fatura değişmeli.
 */
export function cardDoes(id: string, card: LevelCard): boolean {
  if (card.grant) return true;
  const { run, loses, waves } = designOf(id);
  const taken = applyMods(modsOf(id), card.id, levelOfId(id));
  const builds = [...run.map((_, i) => finalBuild(id, run.slice(0, i + 1))), ...loses.map((l) => l.build)].filter((b) => !card.needs || card.needs.some((k) => b[k]));
  return builds.some((build) => {
    const board = boardOf(id, build);
    return waves.slice(1).some((_, i) => {
      const [without, withCard] = [forecastOf(id, board, i + 2), forecastOf(id, board, i + 2, taken)];
      const rest = (f: WaveResult) => JSON.stringify([f.broken, f.bill]);
      return Math.abs(withCard.bottleneck.util - without.bottleneck.util) >= 0.01 || Math.abs(withCard.latencyMs - without.latencyMs) >= 3 || rest(withCard) !== rest(without);
    });
  });
}

/** Örnek kurulum bütün tohumlarda kazanır ve boşta parça bırakmaz. */
export function expectWins(id: string, build: readonly Build[]) {
  for (const seed of SEEDS) {
    const steps = playRun(id, build, seed);
    steps.forEach(({ run }, i) => {
      const last = run.history.at(-1)!;
      expect(last.survived, `${id} tohum ${seed} dalga ${i + 1}: ${last.why} (%${Math.round(last.bottleneck.util * 100)}, ${last.latencyMs} ms)`).toBe(true);
      expect(analyze(run.board).idle, `${id} dalga ${i + 1} boşta`).toEqual([]);
    });
    expect(steps.at(-1)!.run.phase, `${id} tohum ${seed}`).toBe("won");
  }
}

/** Her dalgada en dolu parça, doluluk, gecikme ve para tasarımdaki tabloyla aynı. */
export function expectRows(id: string, build: readonly Build[], rows: readonly Row[]) {
  const steps = playRun(id, build);
  expect(steps.length, id).toBe(rows.length);
  steps.forEach(({ run, forecast: f }, i) => {
    const at = `${id} dalga ${i + 1}`;
    const row = rows[i];
    const top = byId(run.board, f.bottleneck.id)!.kind;
    // Çöken parçanın işini yapan yedek, belgede çökenin adıyla yazar.
    const kind = (Object.entries(scenarioOf(run).waves[i].struck ?? {}).find(([, by]) => by === top)?.[0] as ComponentKind | undefined) ?? top;
    expect(roleOf(kind) === "app" ? "app" : kind, at).toBe(row.top);
    expect(Math.abs(f.bottleneck.util - row.util), `${at} doluluk: motor ${f.bottleneck.util.toFixed(3)}, belge ${row.util}`).toBeLessThanOrEqual(TOLERANCE.util);
    expect(Math.abs(f.latencyMs - row.latency), `${at} gecikme: motor ${f.latencyMs}, belge ${row.latency}`).toBeLessThanOrEqual(TOLERANCE.latency);
    // Belge, dalga başındaki parayı yazar: önceki faturalar harcamadadır, bu dalganınki henüz kesilmemiştir.
    const { reward } = scenarioOf(run).waves[i];
    const paid = f.bill ?? 0;
    expect([run.spent - paid, run.budget + run.spent - (run.phase === "won" ? 0 : reward)], `${at} harcanan / eldeki`).toEqual([row.spent, row.available]);
  });
}

/** Kaybeden kurulum, söylenen dalgada bütün tohumlarda kaybeder; o ana kadarki para ona yeter. */
export function expectLoses(id: string, { name, build, wave }: Losing, seeds: readonly number[] = SEEDS) {
  const { data } = levelOfId(id);
  const board = boardOf(id, build);
  expect(forecastOf(id, board, wave).survived, `${id} "${name}" tahmini`).toBe(false);
  for (const seed of seeds) expect(simulateOf(id, board, wave, seed).survived, `${id} "${name}" dalga ${wave} tohum ${seed}`).toBe(false);
  const cost = (b: Build = {}) => (Object.entries(b) as [ComponentKind, number][]).reduce((s, [k, n]) => s + SPECS[k].cost * n, 0);
  const money = data.budget + data.waves.slice(0, wave - 1).reduce((s, w) => s + w.reward, 0);
  expect(cost(build) - cost(data.prebuilt), `${id} "${name}" alınabilir`).toBeLessThanOrEqual(money);
}

/* ---------------------------------- Metinler ---------------------------------- */

const dict = en as Record<string, string>;
const quizTexts = (q: Quiz) => [...q.intro.map((l) => l.text), ...q.answers.flatMap((a) => [a.text, a.reply])];
/** Bölümün oyuncuya görünen bütün metinleri. */
export const textsOf = (l: LevelDef): string[] => [
  l.title, l.blurb, l.focus, ...l.waves, ...l.rules.flatMap((r) => [r.why, r.hint]), ...quizTexts(l.story), ...(l.story.checkpoints ?? []).flatMap(quizTexts), l.story.won.text, l.story.lost.text,
  ...(l.debrief ? quizTexts(l.debrief) : []), ...(l.dial ? [l.dial.title, ...l.dial.options.flatMap((o) => [o.label, o.effect])] : []),
  ...l.cards.flatMap((c) => [c.title, c.benefit, c.tradeoff, c.prerequisite]), l.stars.third.text,
];
/** Metinde geçen sayılar: gecikme (ms), para ($) ve dalga sayısı. */
export const numbersIn = (text: string) => ({
  ms: [...text.matchAll(/(\d+)\s*ms\b/g)].map((x) => Number(x[1])),
  money: [...text.matchAll(/\$\s?(\d+)|(\d+)\s?\$/g)].map((x) => Number(x[1] ?? x[2])),
  waves: [...text.matchAll(/(\d+)[\s-](?:dalga|waves?\b)/gi)].map((x) => Number(x[1])),
});
/** Girişte gecikme hedefi, bütçe ve dalga sayısı birer kez geçer; söylenen hız son dalganın tepe hızıdır (en çok %5 yuvarlanır). */
export function expectIntro(lines: readonly string[], data: LevelData) {
  const text = lines.join(" ");
  const last = data.waves.at(-1)!;
  const peak = (last.requests / 10) * last.spike;
  expect(lines.length, "girişteki satır sayısı").toBeGreaterThanOrEqual(3);
  expect(lines.length, "girişteki satır sayısı").toBeLessThanOrEqual(4);
  expect(numbersIn(text)).toEqual({ ms: [data.latencyGoalMs], money: [data.budget], waves: [data.waves.length] });
  const rate = Number(/(\d+) (?:istek|requests)/.exec(text)?.[1]);
  expect(Math.abs(rate / peak - 1), `${rate} / ${peak}`).toBeLessThanOrEqual(0.05);
}
const sameQuiz = (q: Quiz, doc: Asked, name: string) => {
  expect(q.answers.map((a) => [dict[a.text], a.good ? "✔" : "", dict[a.reply]]), name).toEqual(doc.answers);
  expect(q.intro.map((l) => dict[l.text]), `${name} soru metni`).toEqual(doc.lines);
};

/** Bütçe, hedef, dalgalar, mağaza ve tuzaklar tasarım dosyasındakilerle aynı. */
export function expectNumbers({ id, data }: LevelDef) {
  const doc = designOf(id);
  expect({ number: data.number, tier: data.tier, budget: data.budget, goal: data.latencyGoalMs, hit: data.cacheHit, edge: data.edgeShare, prebuilt: data.prebuilt }, id).toEqual({ number: doc.number, tier: doc.tier, budget: doc.budget, goal: doc.latencyGoalMs, hit: doc.cacheHit, edge: doc.edgeShare, prebuilt: doc.prebuilt });
  // Süre yalnız model s.job kullanıyorsa bir şey değiştirir; kullanmayan bölümlerde belge 0 yazar.
  if (/\.job\(/.test(data.model.toString())) expect(data.drainSeconds, `${id} drainSeconds`).toBe(doc.drainSeconds);
  const main = ["requests", "readShare", "spike", "reward", "event"];
  expect(data.waves.map((w) => main.map((k) => w[k as keyof typeof w])), id).toEqual(doc.waves.map((w) => main.map((k) => w[k])));
  const down = (w: LevelDef["data"]["waves"][number]) => Object.entries(w.down ?? {}).map(([kind, n]) => [`down_${kind.replaceAll("-", "_")}`, n]);
  const extras = (w: Record<string, unknown>) => Object.fromEntries(Object.entries(w).filter(([k]) => ![...main, "seconds", "label"].includes(k)));
  expect(data.waves.map((w) => ({ ...w.x, ...Object.fromEntries(down(w)), ...(w.dbDown ? { nodedown: w.dbDown } : {}) })), `${id} dalga ekleri`).toEqual(doc.waves.map(extras));
  expect([...data.catalog].sort(), `${id} mağaza`).toEqual([...new Set([...doc.catalog.new, ...doc.catalog.known, ...doc.catalog.decoys])].sort());
  expect([...data.traps].sort(), `${id} tuzaklar`).toEqual([...doc.catalog.decoys].sort());
  expect(new Set(data.waves.map((w) => w.event)).size, `${id}: her dalganın olayı farklı`).toBe(data.waves.length);
}

/**
 * Geçme kuralları belgedekiyle aynı sırada, aynı dalgada ve aynı formülle durur; oyunda da gerçekten kaybettirir:
 * kuralın adını andığı parça alınınca (ya da yasakladığı eklenince) `broken` içinde tam beklenen kurallar bulunur.
 * Ayarın yanlış seçeneği dalgayı kaybettiriyorsa onun kuralı da belgede yazar: (`not n(cdn) or dial != "1h"`).
 * Geri verilenler, bağlantı kuralları izin vermediği için oyunda hiç bozulamayan kurallardır.
 */
export function expectRules(level: LevelDef) {
  const { id, data } = level;
  const doc = designOf(id);
  const dials = level.dial?.options.map((o) => o.id) ?? [""];
  expect(data.rules.map((r) => r.wave), `${id}: kuralların dalgaları`).toEqual(doc.rules.map((r) => r.wave));

  // Formül: adı geçen parçaların 0–3 arası her sayısıyla, geri kalan parçalar yokken ve varken aynı cevap.
  const counts = (kinds: readonly ComponentKind[]): Build[] => kinds.reduce<Build[]>((all, k) => all.flatMap((b) => [0, 1, 2, 3].map((n) => ({ ...b, [k]: n }))), [{}]);
  doc.rules.forEach((rule, i) => {
    const wrong: string[] = [];
    for (const build of counts(rule.kinds))
      for (const rest of [0, 3])
        for (const dial of dials)
          for (const U of [1, 1000]) {
            const n = (k: ComponentKind) => build[k] ?? rest;
            const s: Sym = { wave: rule.wave || 1, event: data.waves[(rule.wave || 1) - 1].event, U, B: 0, P: U, RAW: U, r: 0.5, w: 0.5, hit: 0, edge: 0, n, x: () => 0, job: (v) => v, dial, card: () => false };
            if (data.rules[i].ok(s) !== rule.ok(n, dial)) wrong.push(`${JSON.stringify(build)} ${dial}`);
          }
    expect(wrong, `${id} ${i + 1}. kural, belgede: ${rule.formula}`).toEqual([]);
  });

  // Etki: örnek kurulumun o dalgadaki (her dalgada geçerli kuralda ilk dalgadaki) ve en sondaki hali, kuralı bozacak kadar değiştirilir.
  const guarded: string[] = [];
  doc.rules.forEach((rule, i) => {
    const boards: [Build, string][] = [];
    for (const base of [finalBuild(id, doc.run.slice(0, rule.wave || 1)), finalBuild(id, doc.run)]) {
      for (const kind of rule.kinds) {
        const have = base[kind] ?? 0;
        const main = data.dbKinds.includes(kind); // veritabanı bir tanedir: biri gelince öteki gider
        const none = main ? Object.fromEntries(data.dbKinds.map((k) => [k, 0])) : {};
        for (const n of [0, have - 1, have + 1, 2]) if (n >= 0 && n !== have) boards.push([{ ...base, ...(n > have ? none : {}), [kind]: n }, bestDial(id)]);
        for (const k of main ? data.dbKinds : []) if (!rule.kinds.includes(k)) boards.push([{ ...base, ...none, [k]: 1 }, bestDial(id)]);
      }
      if (/dial/.test(rule.formula)) for (const dial of dials) boards.push([base, dial]);
    }
    let shown = 0;
    let stopped = 0;
    for (const [build, dial] of boards) {
      if (rule.ok((k) => build[k] ?? 0, dial)) continue;
      const board = boardOf(id, build);
      const { valid, active } = analyze(board);
      const live = (k: ComponentKind) => board.nodes.filter((n) => n.kind === k && active.has(n.id)).length;
      if (!valid || rule.ok(live, dial)) {
        stopped++; // bağlantı kuralları izin vermiyor: dalga zaten başlamıyor ya da fazla parça boşta kalıyor
        continue;
      }
      data.waves.forEach((_, w) => {
        const expected = doc.rules.flatMap((r, j) => ((r.wave === 0 || r.wave === w + 1) && !r.ok(live, dial) ? [j] : []));
        expect(forecastOf(id, board, w + 1, { dial }).broken, `${id} dalga ${w + 1}, ${i + 1}. kural (${rule.formula}): ${JSON.stringify(build)}`).toEqual(expected);
        if (expected.includes(i)) shown++;
      });
    }
    expect(shown + stopped, `${id} ${i + 1}. kuralı (${rule.formula}) bozan tahta bulunamadı`).toBeGreaterThan(0);
    if (!shown) guarded.push(`${id} ${i + 1}`);
  });
  return guarded;
}

/** `worksWith`: istenen türler bölümde var; parça son tahtada çalışıyor, bağlantısı sökülünce boşta kalıyor ve oyuncuya ne bağlayacağı söyleniyor. */
export function expectWorksWith(level: LevelDef) {
  const { id, data } = level;
  const known = new Set<ComponentKind>(["client", ...data.catalog, ...(Object.keys(data.prebuilt ?? {}) as ComponentKind[])]);
  const base = finalBuild(id, designOf(id).run);
  for (const [kind, wanted] of Object.entries(level.worksWith ?? {}) as [ComponentKind, readonly ComponentKind[]][]) {
    for (const k of [kind, ...wanted]) expect([...known], `${id} worksWith.${kind}`).toContain(k);
    const board = boardOf(id, { ...base, [kind]: base[kind] || 1 });
    const parts = board.nodes.filter((n) => n.kind === kind);
    const kindAt = (node: string) => byId(board, node)!.kind;
    expect(analyze(board).idle.filter((n) => kindAt(n) === kind), `${id}: ${kind} son tahtada boşta`).toEqual([]);
    const cut = { ...board, links: board.links.filter((l) => !((kindAt(l.to) === kind && wanted.includes(kindAt(l.from))) || (kindAt(l.from) === kind && wanted.includes(kindAt(l.to))))) };
    for (const t of [makeT(), makeT(en)]) {
      const { idle, issues } = analyze(cut, t);
      for (const n of parts) {
        expect(idle, `${id}: ${n.id} bağlantısı sökülünce`).toContain(n.id);
        const said = issues.filter((i) => i.nodes.includes(n.id)).map((i) => i.text).join(" ");
        expect(wanted.some((k) => said.includes(t(SPECS[k].name))), `${id}: ${said}`).toBe(true);
      }
    }
  }
}

/** `feeds`: istenen türler bölümde var; parça son tahtada işini verebiliyor, o bağlantılar sökülünce boşta kalıyor ya da kurulum geçersiz oluyor ve oyuncuya ne bağlayacağı söyleniyor. */
export function expectFeeds(level: LevelDef) {
  const { id, data } = level;
  const known = new Set<ComponentKind>([...data.catalog, ...(Object.keys(data.prebuilt ?? {}) as ComponentKind[])]);
  const base = finalBuild(id, designOf(id).run);
  for (const [kind, wanted] of Object.entries(level.feeds ?? {}) as [ComponentKind, readonly ComponentKind[]][]) {
    for (const k of [kind, ...wanted]) expect([...known], `${id} feeds.${kind}`).toContain(k);
    const board = boardOf(id, { ...base, [kind]: base[kind] || 1 });
    const parts = board.nodes.filter((n) => n.kind === kind);
    const kindAt = (node: string) => byId(board, node)!.kind;
    const whole = analyze(board);
    expect([whole.idle.filter((n) => kindAt(n) === kind), whole.issues.filter((i) => i.level === "error")], `${id}: ${kind} son tahtada`).toEqual([[], []]);
    const cut = { ...board, links: board.links.filter((l) => !((kindAt(l.from) === kind && wanted.includes(kindAt(l.to))) || (kindAt(l.to) === kind && wanted.includes(kindAt(l.from))))) };
    for (const t of [makeT(), makeT(en)]) {
      const { idle, issues } = analyze(cut, t);
      for (const n of parts) {
        const about = issues.filter((i) => i.nodes.includes(n.id));
        expect(idle.includes(n.id) || about.some((i) => i.level === "error"), `${id}: ${n.id} işini veremeyince`).toBe(true);
        const said = about.map((i) => i.text).join(" ");
        expect(wanted.some((k) => said.includes(t(SPECS[k].name))), `${id}: ${said}`).toBe(true);
      }
    }
  }
}

/** Bir bölümün bütün ortak sınamaları. `level` null ise anlaşılır bir hata verir. */
export function checkLevel(level: LevelDef | null) {
  if (!level) throw new Error("Bölüm henüz yazılmamış: levels/<id>.ts içinde `level` null");
  const { id, data } = level;
  const doc = designOf(id);

  describe(`${id}: tasarım dosyasıyla aynı`, () => {
    it("bütçe, hedef, önbellek, dalgalar ve mağaza", () => {
      expect(scenarioById(id).level).toBe(level);
      expectNumbers(level);
    });
    it("geçme kuralları: aynı dalga, aynı formül; parça eksilince dalga kaybedilir", () => expectRules(level));
    it("yalnız belli bir parçaya bağlıyken çalışanlar (worksWith)", () => expectWorksWith(level));
    it("yalnız işini belli bir parçaya verebilirken çalışanlar (feeds)", () => expectFeeds(level));
    it("dalga adları, kural metinleri, yıldız sınırı ve ayar", () => {
      expect(level.waves.map((x) => dict[x])).toEqual(doc.waves.map((w) => w.label));
      expect(level.rules.length).toBe(data.rules.length);
      expect(level.stars.spent).toBe(doc.spentGoal);
      expect(level.dial && { title: dict[level.dial.title], options: level.dial.options.map((o) => dict[o.label]) }).toEqual(doc.dial && { title: doc.dial.title, options: doc.dial.options });
      if (level.dial) {
        expect([...data.catalog, ...Object.keys(data.prebuilt ?? {})]).toEqual(expect.arrayContaining([...dialParts(level.dial)]));
        expect(level.dial.options.map((o) => o.id)).toContain(level.dial.initial);
        expect(level.dial.initial, "başlangıçtaki seçenek en iyisi olmamalı").not.toBe(bestDial(id));
      }
    });
    it("sorular belgedeki İngilizce metin ve sırayla; üç cevap, biri doğru", () => {
      const checkpoints = level.story.checkpoints ?? [];
      sameQuiz(level.story, doc.entry, "giriş sorusu");
      expect(checkpoints.map((c) => c.after)).toEqual(doc.checkpoints.map((c) => c.after));
      checkpoints.forEach((c, i) => sameQuiz(c, doc.checkpoints[i], `${c.after}. dalgadan sonraki soru`));
      expect(storyOf(id), "oyun bölümün kendi hikâyesini kullanır").toBe(level.story);
      for (const c of checkpoints) expect(checkpointAfter(id, c.after - 1)).toBe(c);
      expect(!!level.debrief).toBe(!!doc.debrief);
      if (level.debrief && doc.debrief) sameQuiz(level.debrief, doc.debrief, "kapanış sorusu");
      for (const q of [level.story, ...checkpoints, ...(level.debrief ? [level.debrief] : [])]) expect([q.answers.length, q.answers.filter((a) => a.good).length]).toEqual([3, 1]);
    });
  });

  describe(`${id}: metinler`, () => {
    it("her metnin İngilizcesi var, hiçbiri 190 karakteri aşmaz", () => {
      for (const text of textsOf(level)) {
        expect(dict[text], `İngilizcesi yok: ${text}`).toBeTruthy();
        for (const x of [text, dict[text]]) expect(x.length, x).toBeLessThanOrEqual(190);
      }
    });
    it("hikâyedeki sayılar bölümün sayılarıyla aynı", () => {
      for (const lang of [(x: string) => x, (x: string) => dict[x]]) {
        expectIntro(level.story.intro.map((l) => lang(l.text)), data);
        for (const l of [level.story.won, level.story.lost]) expect(numbersIn(lang(l.text))).toEqual({ ms: [], money: [], waves: [] });
      }
    });
    it("bölüm kartları: kimlikler benzersiz, gereken ve verilen parçalar bölümde satılıyor", () => {
      expect(new Set(level.cards.map((c) => c.id)).size).toBe(level.cards.length);
      for (const c of level.cards) {
        expect(c.id in CARDS, `${c.id} genel kartla aynı adda`).toBe(false);
        for (const kind of [...(c.needs ?? []), ...(c.grant?.part ? [c.grant.part] : [])]) expect([...data.catalog, ...Object.keys(data.prebuilt ?? {})], c.id).toContain(kind);
        if (c.grant?.server) expect(data.catalog, `${c.id}: satın alınmış sunucu yoksa Node.js gelir`).toContain("node");
        if (c.grant?.budget) for (const text of [c.benefit, dict[c.benefit]]) expect(numbersIn(text).money, `${c.id}: verdiği parayı söyler`).toEqual([c.grant.budget]);
      }
    });
  });

  describe(`${id}: oynanış`, () => {
    it("örnek kurulum kartsız ve soru ödülsüz, her tohumda kazanır", () => expectWins(id, doc.run));
    it("örnek kurulumun sayıları belgedeki tabloyla aynı", () => expectRows(id, doc.run, doc.rows));
    it("ikinci yıldızın sınırı örnek kurulumun fiyatı ($5'e yukarı yuvarlanmış); örnek kurulum onu her tohumda alır", () => {
      for (const seed of SEEDS) {
        const { run } = playRun(id, doc.run, seed).at(-1)!;
        expect(level.stars.spent).toBe(Math.ceil(run.spent / 5) * 5);
        expect(starsOf(run)?.slice(0, 2), `tohum ${seed}`).toEqual([true, true]);
      }
    });
    it("her bölüm kartı bir işe yarar; hiçbir sayıyı değiştirmeyen kart para verir", () => {
      for (const c of level.cards) expect(cardDoes(id, c), `${c.id} hiçbir şeyi değiştirmiyor: +$20 verin (grant) ya da modele bir etki ekleyin`).toBe(true);
    });
    it.each(doc.loses.map((l) => [l.name, l] as const))("kaybeden kurulum: %s", (_, l) => expectLoses(id, l));
    it("dil ortada değişince hazır parçalar, ayar ve sonuçlar korunur; İngilizcede Türkçe metin kalmaz", () => {
      const t = makeT(en);
      const { run } = playRun(id, doc.run)[1];
      const moved = reduceRun(newRun(1), { type: "restore", run: JSON.parse(JSON.stringify(run)) }, t);
      expect([moved.board, moved.dial, moved.mods, moved.budget, moved.spent]).toEqual([run.board, run.dial, run.mods, run.budget, run.spent]);
      expect(moved.history.map((h) => [h.latencyMs, h.bottleneck.util, h.broken])).toEqual(run.history.map((h) => [h.latencyMs, h.bottleneck.util, h.broken]));
      const texts = moved.history.flatMap((h) => [h.why, h.bottleneck.label, ...Object.values(h.loads).flatMap((x) => [x.note, x.unit])]);
      expect([...texts, ...analyze(run.board, t).issues.map((i) => i.text)].filter((x) => /[çğışÇĞİŞ]/.test(x))).toEqual([]);
    });
  });
}
