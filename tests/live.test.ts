/** Canlı akış denemesi: yolu oyuncu kurar, dizilen sıra sonucu belirler. */
import { describe, expect, it } from "vitest";
import { byId, CLIENT, newLive, problem, reduce, refund, type Action, type Live, type PartKind } from "../src/lib/game/live/engine";
import { MAX_HEARTS, WAVES, type Kind } from "../src/lib/game/live/level";

const go = (s: Live, ...a: Action[]) => a.reduce(reduce, s);
const buy = (kind: PartKind): Action => ({ type: "buy", kind, target: { on: "auto" } });
const id = (s: Live, kind: Kind) => s.nodes.find((n) => n.kind === kind)!.id;
const upgrade = (s: Live, kind: Kind) => go(s, { type: "upgrade", id: id(s, kind) });
const toFront = (s: Live, kind: Kind) => go(s, ...Array.from({ length: 6 }, (): Action => ({ type: "shift", id: id(s, kind), dir: -1 })));
const path = (s: Live) => {
  const out: Kind[] = [];
  for (let at: string | undefined = CLIENT; at; at = s.links.find((l) => l.from === at)?.to) out.push(byId(s, at)!.kind);
  return out.join(">");
};
const play = (s: Live) => {
  s = go(s, { type: "start" });
  for (let i = 0; s.phase === "wave" && i < 20000; i++) s = go(s, { type: "tick", dt: 1 / 60 });
  return s;
};
const base = () => go(newLive(), buy("server"), buy("db"));
/** 4. dalganın başı: önbellek önde, sunucu ve veritabanı yükseltilmiş. */
const beforeLast = () => {
  let s = play(base());
  s = play(toFront(go(s, buy("cache")), "cache"));
  return play(upgrade(upgrade(s, "server"), "db"));
};

describe("yol", () => {
  it("boş tahta başlamaz, eksik yol nedenini söyler", () => {
    expect(go(newLive(), { type: "start" }).phase).toBe("build");
    expect(problem(go(newLive(), buy("server")))?.text).toMatch(/veritabanına kadar uzat/);
    expect(problem(go(newLive(), buy("db")))?.text).toMatch(/sunucudan geçmeden/);
    expect(problem(base())).toBeNull();
  });
  it("sırayı değiştirmek yolu değiştirir", () => {
    const s = go(play(base()), buy("cache"));
    expect(path(s)).toBe("client>server>cache>db");
    expect(path(toFront(s, "cache"))).toBe("client>cache>server>db");
  });
  it("daire kurulamaz, veritabanından çıkış olmaz", () => {
    const s = play(base());
    const c = go(s, buy("cache"));
    expect(go(c, { type: "connect", from: id(c, "cache"), to: id(c, "server") }).links).toEqual(c.links);
    expect(go(c, { type: "connect", from: id(c, "db"), to: id(c, "cache") }).links).toEqual(c.links);
  });
  it("satılan parçanın yeri kapanır ve parası döner", () => {
    const s = play(base());
    const c = go(s, buy("cache"));
    expect(refund(c, id(c, "cache"))).toBe(20);
    const sold = go(c, { type: "sell", id: id(c, "cache") });
    expect(sold.money).toBe(s.money);
    expect(path(sold)).toBe("client>server>db");
  });
  it("dalga ortasında düzenleme istek kaybettirmez", () => {
    let s = go(play(base()), buy("cache"), { type: "start" });
    for (let i = 0; i < 200; i++) s = go(s, { type: "tick", dt: 1 / 60 });
    const live = (x: Live) => [...x.moving.map((v) => v.req.id), ...x.nodes.flatMap((n) => n.queue.map((r) => r.id))].sort((a, b) => a - b);
    expect(live(s).length).toBeGreaterThan(0);
    const moved = go(s, { type: "shift", id: id(s, "cache"), dir: -1 });
    expect(path(moved)).toBe("client>cache>server>db");
    expect(live(moved)).toEqual(live(s));
    expect(moved.nodes.some((n) => n.off > 0)).toBe(true);
    expect(live(go(s, { type: "sell", id: id(s, "cache") }))).toEqual(live(s));
  });
});

describe("denge: sıra sonucu belirler", () => {
  it("ilk dalga iki parçayla geçer, hiçbir şey eklemeyen sonunda çöker", () => {
    const one = play(base());
    expect([one.wave, one.hearts]).toEqual([1, MAX_HEARTS]);
    let s = one;
    for (let i = 0; i < WAVES.length && s.phase === "build"; i++) s = play(s);
    expect(s.phase).toBe("lost");
  });
  it("önbellek önde can kaybettirmez, arkada kaybettirir", () => {
    const s = go(play(base()), buy("cache"));
    expect(play(toFront(s, "cache")).hearts).toBe(MAX_HEARTS);
    expect(play(s).hearts).toBeLessThan(MAX_HEARTS);
  });
  it("aynı parçalar ve parayla süzgeç önde kazanır, sonda kaybeder", () => {
    const s = go(beforeLast(), buy("filter"));
    expect(s.wave).toBe(WAVES.length - 1);
    const front = play(toFront(s, "filter"));
    expect([front.phase, front.hearts]).toEqual(["won", MAX_HEARTS]);
    expect(play(s).phase).toBe("lost");
  });
  it("kaybedilen dalga başındaki tahtayla yeniden denenir", () => {
    const s = beforeLast();
    const again = go(play(s), { type: "retry" });
    expect([again.phase, again.wave, again.money, again.hearts]).toEqual(["build", s.wave, s.money, s.hearts]);
  });
});
