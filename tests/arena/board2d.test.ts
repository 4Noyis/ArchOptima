/** 2B tahta: seçili parçanın × düğmesi (bağlantıyı kaldır) bağlantı noktasının üstüne gelmez. */
import { describe, expect, it } from "vitest";
import { unlinkSide, UNLINK_GAP } from "@/components/game/ruler";
import { HEX, hexCenter } from "@/lib/game/hex";
import type { Cell } from "@/lib/game/board";

/** Plakanın sağ üst köşesi: game.module.css içindeki `.port` (sağ kenar, yüksekliğin dörtte biri). */
const PLATE = 0.82;
const port = (c: Cell) => ({ x: hexCenter(c).x + (PLATE * HEX) / 2, y: hexCenter(c).y - PLATE / 2 });

/** 1280 px ekranda birim 63 px, telefonda 54 px'tir. Düğme 26 px'lik kare, noktanın dokunma alanı 25 px yarıçaplıdır. */
const [WIDE, PHONE, BUTTON] = [63, 54, 26];
const from: Cell = [3, 1];
const around: [string, Cell][] = [["sağ", [4, 1]], ["sol", [2, 1]], ["sağ üst", [4, 0]], ["sol üst", [3, 0]], ["sağ alt", [4, 2]], ["sol alt", [3, 2]]];
const button = (to: Cell, gap: number) => {
  const [a, b] = [hexCenter(from), hexCenter(to)];
  const side = unlinkSide(a, b);
  return { x: (a.x + b.x) / 2 + side.x * gap, y: (a.y + b.y) / 2 + side.y * gap };
};

describe("bağlantıyı kaldır düğmesi", () => {
  it.each(around)("%s komşuya giden bağlantıda iki parçanın da noktasından uzaktadır", (_, to) => {
    for (const gap of Object.values(UNLINK_GAP)) {
      const { x, y } = button(to, gap);
      for (const p of [port(from), port(to)]) expect(Math.hypot(x - p.x, y - p.y) * WIDE).toBeGreaterThan(36);
    }
  });
  it("birden çok komşu bağlıyken düğmeler birbirine binmez", () => {
    for (const [i, [a, one]] of around.entries())
      for (const [b, two] of around.slice(i + 1)) {
        const [p, q] = [button(one, UNLINK_GAP.crowded), button(two, UNLINK_GAP.crowded)];
        const apart = Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y));
        expect(apart * WIDE, `${a} ile ${b}`).toBeGreaterThan(BUTTON);
        // Telefonda en çok kenarları değer
        expect(apart * PHONE, `${a} ile ${b}, telefon`).toBeGreaterThan(BUTTON - 2);
      }
  });
});
