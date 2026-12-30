/** Öğretici bölüm: metni izleyen oyuncu, hangi sunucu/veritabanı/kartı seçerse seçsin bölümü bitirebilmeli. */
import { describe, expect, it } from "vitest";
import en from "../src/i18n/en/tutorial.json";
import { canConnect, CLIENT_ID } from "../src/lib/game/board";
import { roleOf, SPECS, type ComponentKind, type Role } from "../src/lib/game/components";
import { newRun, reduceRun, type Action, type Run } from "../src/lib/game/run";
import { catalogOf, SCENARIOS, TUTORIAL } from "../src/lib/game/scenario";
import { forecast } from "../src/lib/game/simulation";
import { currentStep, TUTORIAL_HINTS, TUTORIAL_STEPS } from "../src/lib/game/tutorial";

const go = (r: Run, ...a: Action[]) => a.reduce(reduceRun, r);
const start = (seed = 1) => go(newRun(seed), { type: "start", scenario: TUTORIAL.id });
const of = (r: Run, role: Role) => r.board.nodes.filter((n) => roleOf(n.kind) === role);
const at = (r: Run, acked: string[] = []) => currentStep(r, acked)?.step.id ?? null;
const textOf = (r: Run, acked: string[] = []) => currentStep(r, acked)!.step.text;
const SHOP = catalogOf(TUTORIAL);
const APPS = SHOP.filter((k) => roleOf(k) === "app");
const DBS = SHOP.filter((k) => roleOf(k) === "db");
const PAIRS = APPS.flatMap((a) => DBS.filter((d) => SPECS[a].cost + SPECS[d].cost <= TUTORIAL.budget).map((d) => [a, d] as const));
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8];

/** Yalnız metindeki ipucunu uygulayan oyuncu: her ipucu için tek bir hamle. */
function obey(r: Run, text: string): Run {
  const H = TUTORIAL_HINTS;
  const place = (kind: ComponentKind) => go(r, { type: "place", kind });
  const link = (from: string, to: string) => go(r, { type: "connect", from, to });
  const lb = of(r, "lb")[0]?.id;
  const front = of(r, "edge").find((e) => r.board.links.some((l) => l.from === CLIENT_ID && l.to === e.id))?.id ?? CLIENT_ID;
  const apps = of(r, "app");
  const db = of(r, "db")[0]?.id;
  switch (text) {
    case H.buyLb.text: return place("nginx");
    case H.secondServer.text: return place("python");
    case H.buyCache.text: return place("memcached");
    case H.unlink.text: return go(r, { type: "disconnect", ...r.board.links.find((l) => l.from === front)! });
    case H.linkLb.text: return link(front, lb);
    case H.lbServers.text: return link(lb, apps.find((a) => canConnect(r.board, lb, a.id).ok)!.id);
    case H.serverDb.text: return link(apps.find((a) => canConnect(r.board, a.id, db).ok)!.id, db);
    case H.linkCache.text: {
      const c = of(r, "cache")[0].id;
      return link(apps.find((a) => canConnect(r.board, a.id, c).ok)!.id, c);
    }
    default: throw new Error(`uygulanamayan ipucu: ${text}`);
  }
}

/** İkinci dalga hazırlığını ipuçlarını izleyerek bitirir. */
function prepare(r: Run, acked: string[]): { run: Run; moves: number } {
  let moves = 0;
  while (at(r, acked) === "prepare") {
    const next = obey(r, textOf(r, acked));
    expect(next.notice?.tone, next.notice?.text).not.toBe("error");
    expect(next.board).not.toEqual(r.board);
    r = next;
    expect(++moves).toBeLessThan(15);
  }
  return { run: r, moves };
}

/** İlk dalgayı adım adım oynar ve her adımın sırayla geldiğini doğrular. */
function firstWave(app: ComponentKind, db: ComponentKind, seed: number) {
  let r = start(seed);
  expect(at(r)).toBe("server");
  r = go(r, { type: "place", kind: app });
  expect(at(r)).toBe("db");
  r = go(r, { type: "place", kind: db });
  expect(at(r)).toBe("client");
  r = go(r, { type: "connect", from: CLIENT_ID, to: `${app}-1` });
  expect(at(r)).toBe("link");
  r = go(r, { type: "connect", from: `${app}-1`, to: `${db}-1` });
  expect(at(r)).toBe("forecast");
  expect(at(r, ["forecast"])).toBe("start");
  r = go(r, { type: "test" });
  expect(r.phase).toBe("question");
  expect(at(r, ["forecast"])).toBeNull(); // soru sorulurken öğretici susar
  r = go(r, { type: "continue" });
  expect(r.phase).toBe("cards");
  expect(at(r, ["forecast"])).toBe("card");
  return r;
}

describe("öğretici", () => {
  it("numaralı senaryolardan ayrıdır", () => {
    expect(SCENARIOS.map((s) => s.id)).not.toContain(TUTORIAL.id);
  });

  it("alınabilen her sunucu × veritabanı ve sunulan her kartla, metni izleyen oyuncu kazanır", () => {
    expect(PAIRS).toHaveLength(4); // Python/Node.js × SQLite/MySQL
    for (const [app, db] of PAIRS)
      for (const seed of SEEDS) {
        const cards = firstWave(app, db, seed);
        for (const card of cards.offer) {
          let r = go(cards, { type: "pick", card });
          const acked = ["forecast"];
          expect(["look"]).toContain(at(r, acked));
          acked.push("look");
          r = prepare(r, acked).run;
          expect(at(r, acked), `${app}+${db} #${seed} ${card}`).toBe("finish");
          r = go(r, { type: "test" });
          expect(r.phase, `${app}+${db} #${seed} ${card}: ${r.history.at(-1)!.why}`).toBe("won");
          expect(at(r, acked)).toBeNull();
        }
      }
  });

  it("her ilk seçimde son iyileştirme gerçekten gerekir; kapasite kartı güçlü seçimde adımı kendiliğinden geçirir", () => {
    const second = (app: ComponentKind, db: ComponentKind, card: "funding" | "appTune") => {
      const r = go({ ...firstWave(app, db, 1), offer: [card] }, { type: "pick", card });
      return forecast(r.board, TUTORIAL.waves[1], r.mods, TUTORIAL.latencyGoalMs)!.survived;
    };
    expect(PAIRS.map(([app, db]) => second(app, db, "funding"))).toEqual([false, false, false, false]);
    expect(second("node", "mysql", "appTune")).toBe(true);
  });

  it("ilk dalgadan sonra bütçe sıfır olsa bile ödülle hazırlık biter", () => {
    for (const [app, db] of PAIRS) {
      const c = firstWave(app, db, 1);
      for (const card of c.offer) {
        const picked = go({ ...c, budget: TUTORIAL.waves[0].reward }, { type: "pick", card });
        const r = prepare(picked, ["forecast", "look"]).run;
        expect(at(r, ["forecast", "look"])).toBe("finish");
      }
    }
  });

  it("aynı dalga içinde geri alınan hamle adımı da geri alır", () => {
    let r = go(start(), { type: "place", kind: "node" }, { type: "place", kind: "sqlite" }, { type: "connect", from: CLIENT_ID, to: "node-1" }, { type: "connect", from: "node-1", to: "sqlite-1" });
    expect(at(go(r, { type: "disconnect", from: "node-1", to: "sqlite-1" }))).toBe("link");
    expect(at(go(r, { type: "disconnect", from: CLIENT_ID, to: "node-1" }))).toBe("client");
    expect(at(go(r, { type: "remove", id: "sqlite-1" }))).toBe("db");
    r = go(r, { type: "remove", id: "node-1" });
    expect(at(r)).toBe("server");
  });

  it("para biterse satışı söyler; satınca adım yeniden mümkün olur", () => {
    let r = go(start(), { type: "place", kind: "mysql" }, { type: "place", kind: "redis" }, { type: "place", kind: "nginx" }, { type: "place", kind: "nginx" });
    expect(at(r)).toBe("server");
    expect(textOf(r)).toBe(TUTORIAL_HINTS.money.text);
    r = go(r, { type: "remove", id: "redis-1" });
    expect(r.budget).toBe(TUTORIAL.budget - SPECS.mysql.cost - 2 * SPECS.nginx.cost);
    expect(textOf(r)).not.toBe(TUTORIAL_HINTS.money.text);
  });

  it("yolu yarım bırakan giriş bileşeninde ne yapılacağını söyler", () => {
    const r = go(start(), { type: "place", kind: "node" }, { type: "place", kind: "sqlite" }, { type: "place", kind: "nginx" }, { type: "connect", from: CLIENT_ID, to: "nginx-1" });
    expect(textOf(r)).toBe(TUTORIAL_HINTS.halfPath.text);
    expect(at(go(r, { type: "connect", from: "nginx-1", to: "node-1" }))).toBe("link");
  });

  it("rastgele hamlelerde hiçbir adım tıkanmaz: hep bir adım var ve ipucu mümkün", () => {
    let seed = 12345;
    const rand = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    for (let game = 0; game < 300; game++) {
      let r = start(1 + (game % 8));
      for (let i = 0; i < 30 && (r.phase === "build" || r.phase === "question" || r.phase === "cards"); i++) {
        const ids = r.board.nodes.map((n) => n.id);
        const pick = () => ids[rand(ids.length)];
        const move = rand(10);
        if (r.phase === "question") r = go(r, { type: "continue" });
        if (r.phase === "cards") r = go(r, { type: "pick", card: r.offer[rand(r.offer.length)] });
        else if (move < 3) r = go(r, { type: "place", kind: SHOP[rand(SHOP.length)] });
        else if (move < 6) r = go(r, { type: "connect", from: pick(), to: pick() });
        else if (move < 7) r = go(r, { type: "remove", id: pick() });
        else if (move < 8 && r.board.links.length) r = go(r, { type: "disconnect", ...r.board.links[rand(r.board.links.length)] });
        else if (rand(2)) r = go(r, { type: "test" });
        if (r.phase === "build" || r.phase === "cards") {
          const step = currentStep(r, ["forecast", "look"]);
          expect(step).not.toBeNull();
          if (step!.step.id === "server") expect(of(r, "app")).toHaveLength(0);
        }
      }
    }
  });

  it("her adım ve ipucu metninin İngilizcesi var ve kısadır", () => {
    const dict = en as Record<string, string>;
    for (const { text } of [...TUTORIAL_STEPS, ...Object.values(TUTORIAL_HINTS)]) {
      expect(dict[text], text).toBeTruthy();
      expect(text.length, text).toBeLessThanOrEqual(170);
      expect(dict[text].length, dict[text]).toBeLessThanOrEqual(170);
    }
  });
});
