/** 2B tahta: seçili parçanın × düğmesi (bağlantıyı kaldır) bağlantı noktasının üstüne gelmez. */
import { describe, expect, it } from "vitest";
import { unlinkSide, UNLINK_GAP } from "@/components/game/ruler";
import { HEX, hexCenter } from "@/lib/game/hex";
import type { Cell } from "@/lib/game/board";

/** Plakanın sağ üst köşesi: game.module.css içindeki `.port` (sağ kenar, yüksekliğin dörtte biri). */
const PLATE = 0.82;
const port = (c: Cell) => ({ x: hexCenter(c).x + (PLATE * HEX) / 2, y: hexCenter(c).y - PLATE / 2 });

describe("bağlantıyı kaldır düğmesi", () => {
  const from: Cell = [3, 1];
  const around: [string, Cell][] = [["sağ", [4, 1]], ["sol", [2, 1]], ["sağ üst", [4, 0]], ["sol üst", [3, 0]], ["sağ alt", [4, 2]], ["sol alt", [3, 2]]];
  it.each(around)("%s komşuya giden bağlantıda iki parçanın da noktasından uzaktadır", (_, to) => {
    const [a, b] = [hexCenter(from), hexCenter(to)];
    expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeCloseTo(HEX);
    const side = unlinkSide(a, b);
    const button = { x: (a.x + b.x) / 2 + side.x * UNLINK_GAP, y: (a.y + b.y) / 2 + side.y * UNLINK_GAP };
    // 1280 px ekranda birim 63 px'tir: noktanın dokunma alanı 25 px, düğmenin yarısı 13 px.
    for (const cell of [from, to]) expect(Math.hypot(button.x - port(cell).x, button.y - port(cell).y) * 63).toBeGreaterThan(38);
  });
});
