import { describe, expect, it, vi } from "vitest";
import { en } from "../src/i18n/en";
import { makeT } from "../src/i18n/core";
import { analyze, canConnect, canOccupy, label, shortLabel } from "../src/lib/game/board";
import { CARDS } from "../src/lib/game/cards";
import { SHOP, SHOP_GROUPS, SPECS } from "../src/lib/game/components";
import { EVENTS } from "../src/lib/game/events";
import { affordable, newRun, reduceRun, type Action, type Run } from "../src/lib/game/run";
import { catalogOf, SCENARIOS, TIERS } from "../src/lib/game/scenario";
import { forecast } from "../src/lib/game/simulation";

/** Klasik motorun sınamaları: yeni sözleşmeyle yazılan bölümler devre dışı bırakılır; onların metinlerini tests/arena/kit.ts sınar. */
vi.mock("../src/lib/game/levels", async (original) => ({ ...(await original<object>()), LEVELS: {} }));

const t = makeT(en);
const TR = /[çğışÇĞİŞ]/;

const texts: string[] = [];
/** Eylemleri sırayla oynar; her adımın bildirimini toplar. */
const play = (r: Run, ...actions: Action[]) =>
  actions.reduce((run, a) => {
    const next = reduceRun(run, a, t);
    if (next.notice) texts.push(next.notice.text);
    return next;
  }, r);
const collectResult = (r: Run) =>
  r.history.forEach((h) => texts.push(h.why, h.bottleneck.label, ...Object.values(h.loads).flatMap((l) => [l.note, l.unit])));
const collectBoard = (r: Run) => {
  const ids = r.board.nodes.map((n) => n.id);
  texts.push(...analyze(r.board, t).issues.map((i) => i.text), ...ids.flatMap((id) => [label(r.board, id, t), shortLabel(r.board, id, t)]));
  for (const from of [...ids, "yok-1"])
    for (const to of ids) {
      const c = canConnect(r.board, from, to, t);
      if (!c.ok) texts.push(c.reason);
    }
  for (const at of [[0, 2], [-1, 0]] as const) {
    const c = canOccupy(r.board, [...at], undefined, t);
    if (!c.ok) texts.push(c.reason);
  }
};
const started = (budget = 10_000) => ({ ...play(newRun(1), { type: "start" }), budget });

describe("oyun metinleri İngilizce", () => {
  it("her bileşenle yerleştirme, bağlama ve engeller", () => {
    let r = started();
    for (const kind of [...SHOP, ...SHOP]) r = play(r, { type: "place", kind }); // ikinci turda tahta dolar
    collectBoard(r);
    expect(new Set(r.board.nodes.map((n) => n.kind)).size).toBe(SHOP.length + 1);
    for (const a of r.board.nodes)
      for (const b of r.board.nodes) r = play(r, { type: "connect", from: a.id, to: b.id });
    collectBoard(r);
    r = play(r, { type: "remove", id: "client" }, { type: "move", id: "client", at: [1, 1] }, { type: "remove", id: r.board.nodes[1].id });
    r = play(r, { type: "disconnect", ...r.board.links[0] });
    for (const kind of SHOP) {
      const money = affordable({ ...r, budget: 0 }, kind, t);
      if (!money.ok) texts.push(money.reason);
    }
    play({ ...r, phase: "cards" }, { type: "place", kind: "node" }, { type: "move", id: "x", at: [0, 0] }, { type: "remove", id: "x" }, { type: "connect", from: "client", to: "x" }, { type: "disconnect", from: "client", to: "x" });
    play(started(), { type: "test" });
    expect(texts.filter((x) => TR.test(x))).toEqual([]);
  });

  it("dalga sonuçları, kartlar ve taşınan koşu", () => {
    for (const sc of SCENARIOS) {
      let r = play(newRun(1), { type: "start", scenario: sc.id });
      r = { ...r, budget: 10_000 };
      // Bölümde satılan her rolden bir parça (iki sunucu), uçtan uca bağlı
      const sold = catalogOf(sc);
      const [edge, lb, app, app2, db] = [["cdn", "varnish"], ["haproxy", "nginx"], ["node"], ["go", "python"], ["postgres", "mysql"]].map((ks) => sold.find((k) => ks.includes(k))!);
      r = play(r, ...[edge, lb, app, app2, "redis" as const, "kafka" as const, db].map((kind) => ({ type: "place", kind }) as const));
      const links: [string, string][] = [["client", edge], [edge, lb], [lb, app], [lb, app2], [app, db], [app2, db], [app, "redis"], [app2, "redis"], [app, "kafka"], ["kafka", db]];
      r = play(r, ...links.map(([from, to]) => ({ type: "connect", from: from === "client" ? from : `${from}-1`, to: `${to}-1` }) as const));
      if (sold.includes("replica")) r = play(r, { type: "place", kind: "replica" }, { type: "connect", from: `${db}-1`, to: "replica-1" });
      while (r.phase === "build") {
        const f = forecast(r.board, sc.waves[r.waveIndex], r.mods, sc.latencyGoalMs, t)!;
        texts.push(f.why, ...Object.values(f.loads).map((l) => l.note));
        r = play(r, { type: "test" });
        if (r.phase === "question") r = play(r, { type: "continue" });
        if (r.phase === "cards") r = play(r, { type: "pick", card: r.offer[0] });
      }
      collectResult(r);

      // Türkçe oynanmış koşu İngilizceye taşınınca sonuç metinleri yeniden üretilir.
      const tr = reduceRun({ ...r, phase: "build", history: [], tested: [], waveIndex: 0 }, { type: "test" });
      const moved = reduceRun(newRun(1), { type: "restore", run: JSON.parse(JSON.stringify(tr)) }, t);
      expect(moved.history.map((h) => h.latencyMs)).toEqual(tr.history.map((h) => h.latencyMs));
      expect(moved.notice).toBeNull();
      collectResult(moved);
    }
    expect(texts.filter((x) => TR.test(x))).toEqual([]);
  });

  it("tanınmayan kayıt yok sayılır", () => {
    const run = newRun(1);
    for (const bad of [{ ...run, scenario: "?" }, { ...run, phase: "?" }, {}])
      expect(reduceRun(run, { type: "restore", run: bad as Run }, t)).toBe(run);
  });

  it("tablo metinleri", () => {
    const table = [
      ...Object.values(SPECS).flatMap((s) => [s.name, s.short, s.roleLabel, s.summary, s.stats]),
      ...SHOP_GROUPS.map((g) => g.title),
      ...Object.values(EVENTS).flatMap((e) => [e.title, e.topic, e.effect, e.counter]),
      ...Object.values(CARDS).flatMap((c) => [c.title, c.benefit, c.tradeoff, c.prerequisite, c.category]),
      ...TIERS.flatMap((x) => [x.label, x.hint]),
      ...SCENARIOS.flatMap((s) => [s.title, s.blurb, s.focus, ...s.waves.map((w) => w.label)]),
    ];
    expect(table.map((x) => t(x)).filter((x) => TR.test(x))).toEqual([]);
    expect(t(SPECS.redis.summary)).toContain(t("%65"));
    expect(t(SPECS.redis.stats).split(" · ")).toHaveLength(2);
  });
});
