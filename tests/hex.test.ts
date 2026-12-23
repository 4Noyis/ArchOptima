import { describe, expect, it } from "vitest";
import type { Cell } from "../src/lib/game/board";
import { BOARD, SPECS } from "../src/lib/game/components";
import { CELLS, hexAt, hexCenter, linkPath } from "../src/lib/game/hex";

describe("altıgen tahta", () => {
  it("her hücrenin merkezi ve merkeze yakın noktalar o hücreyi verir", () => {
    expect(CELLS).toHaveLength(BOARD.cols * BOARD.rows);
    for (const c of CELLS) {
      const { x, y } = hexCenter(c);
      for (const [dx, dy] of [[0, 0], [0.8, 0], [-0.8, 0], [0, 0.7], [0, -0.7]]) expect(hexAt({ x: x + dx, y: y + dy })).toEqual(c);
    }
  });
  it("komşu merkezler eşit uzaklıkta; tahtanın uzağı hücre sayılmaz", () => {
    const d = (a: Cell, b: Cell) => Math.hypot(hexCenter(a).x - hexCenter(b).x, hexCenter(a).y - hexCenter(b).y);
    for (const n of [[2, 1], [4, 1], [3, 0], [4, 0], [3, 2], [4, 2]] as Cell[]) expect(d([3, 1], n)).toBeCloseTo(Math.sqrt(3));
    expect(hexAt({ x: -2, y: 0 })).toBeNull();
    expect(hexAt({ x: 3, y: 9 })).toBeNull();
  });
  it("yol, aradaki parçanın üstünden geçmez", () => {
    expect(linkPath([0, 2], [1, 2], [], 0.7)).toHaveLength(2);
    const block: Cell = [3, 2];
    const o = hexCenter(block);
    const path = linkPath([2, 2], [4, 2], [block], 0.7);
    expect(Math.min(...path.map((p) => Math.hypot(p.x - o.x, p.y - o.y)))).toBeGreaterThan(0.9);
  });
  it("otomatik yerleştirme hücreleri tahtanın içinde", () => {
    for (const s of Object.values(SPECS)) expect(s.home[0] < BOARD.cols && s.home[1] < BOARD.rows, s.kind).toBe(true);
  });
});
