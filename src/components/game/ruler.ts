/**
 * Kesim matının ölçüleri: ızgara, sarı çerçeve ve üstündeki sayılar. 2B ve 3B tahta aynı matı bu sayılarla çizer.
 * Birim altıgenin kenarı, başlangıç ilk hücrenin merkezidir (hex.ts).
 */
import { BOARD } from "@/lib/game/components";
import type { Cell } from "@/lib/game/board";
import { HEX, hexCenter, linkPath, SPAN_X, SPAN_Y, type Pt } from "@/lib/game/hex";

/** Izgara aralığı. Hücre merkezleri, yarım hücre kayan satırlarda da, hep bir kesişime düşer. */
const PX = HEX / 8;
const PY = 1.5 / 7;
/** Çerçeve, ilk ve son merkezin bu kadar aralık dışındadır. */
const GAP = 5;
export const FRAME = { x0: -GAP * PX, y0: -GAP * PY, x1: SPAN_X + GAP * PX, y1: SPAN_Y + GAP * PY };
/** Çerçevenin üstündeki sayıların taştığı pay ile birlikte bütün mat. */
const BLEED = 0.13;
export const SHEET = { x0: FRAME.x0 - BLEED, y0: FRAME.y0 - BLEED, w: FRAME.x1 - FRAME.x0 + 2 * BLEED, h: FRAME.y1 - FRAME.y0 + 2 * BLEED };

const steps = (from: number, to: number, by: number) => Array.from({ length: Math.round((to - from) / by) + 1 }, (_, i) => from + i * by);
export const GRID_X = steps(FRAME.x0, FRAME.x1, PX);
export const GRID_Y = steps(FRAME.y0, FRAME.y1, PY);

/** Cetvel sayıları gerçek sütun ve satırlardır. Üst kenar ilk satırın, alt kenar yarım hücre kayan son satırın sütunlarını sayar. */
export const MARKS: (Pt & { n: number })[] = [
  ...Array.from({ length: BOARD.cols }, (_, c) => [{ n: c + 1, x: hexCenter([c, 0]).x, y: FRAME.y0 }, { n: c + 1, x: hexCenter([c, BOARD.rows - 1]).x, y: FRAME.y1 }]).flat(),
  ...Array.from({ length: BOARD.rows }, (_, r) => [FRAME.x0, FRAME.x1].map((x) => ({ n: r + 1, x, y: hexCenter([0, r]).y }))).flat(),
];

/** Çerçevenin içine bakan cetvel çizgileri: her aralıkta bir, dördüncüde uzun. */
export const TICKS: [Pt, Pt][] = [
  ...GRID_X.flatMap((x, i): [Pt, Pt][] => {
    const l = (i - GAP) % 4 ? 0.05 : 0.1;
    return [[{ x, y: FRAME.y0 }, { x, y: FRAME.y0 + l }], [{ x, y: FRAME.y1 }, { x, y: FRAME.y1 - l }]];
  }),
  ...GRID_Y.flatMap((y, i): [Pt, Pt][] => {
    const l = (i - GAP) % 7 ? 0.05 : 0.1;
    return [[{ x: FRAME.x0, y }, { x: FRAME.x0 + l, y }], [{ x: FRAME.x1, y }, { x: FRAME.x1 - l, y }]];
  }),
];

/** Nokta, merkezi `o` olan plakanın içinde mi? Plaka, üst yüzü ile onun `depth` kadar aşağıdaki kopyasıdır. */
function onPlate(p: Pt, o: Pt, r: number, depth: number): boolean {
  const inHex = (x: number, y: number) => x <= (r * HEX) / 2 && y <= r - x / HEX;
  const [x, y] = [Math.abs(p.x - o.x), p.y - o.y];
  return inHex(x, Math.abs(y)) || inHex(x, Math.abs(y - depth)) || (x <= (r * HEX) / 2 && y > 0 && y < depth);
}

/** Bağlantının iki plaka arasında görünen kısmı: şerit plakaların altından çıkar, ok ucu hedefin kenarında biter. `r` plakanın yarıçapı. */
export function stripPath(from: Cell, to: Cell, others: Cell[], r: number, depth: number): Pt[] {
  const pts = linkPath(from, to, others, 0);
  const leave = (path: Pt[], o: Pt): Pt[] => {
    const i = path.findIndex((p) => !onPlate(p, o, r, depth));
    if (i < 1) return path;
    let [a, b] = [path[i - 1], path[i]];
    for (let k = 0; k < 12; k++) {
      const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      if (onPlate(m, o, r, depth)) a = m;
      else b = m;
    }
    return [b, ...path.slice(i)];
  };
  return leave(leave(pts, hexCenter(from)).reverse(), hexCenter(to)).reverse();
}

/** Kısa bağlantının kaldırma düğmesi çizgiden bu kadar uzakta durur. Birden çok kısa bağlantı varsa yaklaşır: komşu düğmeler birbirine binmez. */
export const UNLINK_GAP = { alone: 0.34, crowded: 0.2 } as const;
/** Hangi yanda? Eğik çizginin üst yanında, yatay çizginin altında: parçaların sağ üst köşesi bağlantı noktasınındır. */
export function unlinkSide(from: Pt, to: Pt): Pt {
  const [dx, dy] = [to.x - from.x, to.y - from.y];
  const len = Math.hypot(dx, dy);
  if (Math.abs(dy) < len * 0.01) return { x: 0, y: 1 };
  const up = dx < 0 ? -1 : 1;
  return { x: (dy / len) * up, y: (-dx / len) * up };
}
