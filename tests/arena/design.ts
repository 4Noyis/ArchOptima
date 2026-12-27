/**
 * Tasarım dosyalarını (docs/arena/levels) okuyan ayrıştırıcı. Sınama takımı (kit.ts) ile denge ölçümleri (scripts/balance.ts)
 * aynı sayıları buradan alır; betik vitest dışında çalıştığı için bu dosya vitest'i içeri almaz.
 */
import fs from "node:fs";
import path from "node:path";
import { parse } from "yaml";
import type { ComponentKind } from "../../src/lib/game/components";
import type { Build } from "../../src/lib/game/levels/types";
import type { Tier } from "../../src/lib/game/scenario";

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
export const plus = (a: Build, b: Build = {}): Build => (Object.entries(b) as [ComponentKind, number][]).reduce((sum, [k, n]) => ({ ...sum, [k]: (sum[k] ?? 0) + n }), a);
export type Asked = { lines: string[]; answers: string[][] };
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
