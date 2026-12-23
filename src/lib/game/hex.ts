/**
 * Altıgen tahta geometrisi (sivri ucu yukarıda, tek satırlar yarım hücre sağda).
 * Birim, altıgenin kenar uzunluğudur; 2D ve 3D görünümler aynı ölçüleri kendi ölçeğiyle çarpar.
 */
import type { Cell } from "./board";
import { BOARD } from "./components";

export type Pt = { x: number; y: number };
export const HEX = Math.sqrt(3);
/** İlk ve son hücre merkezleri arasındaki uzaklık. */
export const SPAN_X = HEX * (BOARD.cols - 0.5);
export const SPAN_Y = 1.5 * (BOARD.rows - 1);

export const hexCenter = ([c, r]: Cell): Pt => ({ x: HEX * (c + (r % 2) / 2), y: 1.5 * r });
/** Köşeler, üstten başlayarak. */
export const hexCorners = (radius = 1): Pt[] => Array.from({ length: 6 }, (_, i) => ({ x: Math.sin((i * Math.PI) / 3) * radius, y: -Math.cos((i * Math.PI) / 3) * radius }));
export const CELLS: Cell[] = Array.from({ length: BOARD.cols * BOARD.rows }, (_, i) => [i % BOARD.cols, Math.floor(i / BOARD.cols)]);

/** Noktaya en yakın hücre; kenarın biraz dışına bırakılan da sayılır. */
export function hexAt(p: Pt): Cell | null {
  let best: Cell | null = null;
  let score = 1.35;
  for (const cell of CELLS) {
    const q = hexCenter(cell);
    const d = Math.hypot(q.x - p.x, q.y - p.y);
    if (d < score) [best, score] = [cell, d];
  }
  return best;
}

/** İki parça arasındaki yol: düz çizgi; araya başka parça giriyorsa çevresinden kıvrılır. Uçlar `trim` kadar kısaltılır. */
export function linkPath(from: Cell, to: Cell, others: Cell[], trim: number): Pt[] {
  const a = hexCenter(from);
  const b = hexCenter(to);
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const u = { x: (b.x - a.x) / len, y: (b.y - a.y) / len };
  let via: Pt | null = null;
  let near = 0.72;
  for (const o of others.map(hexCenter)) {
    const along = (o.x - a.x) * u.x + (o.y - a.y) * u.y;
    const side = (o.x - a.x) * -u.y + (o.y - a.y) * u.x;
    if (along < 0.8 || along > len - 0.8 || Math.abs(side) >= near) continue;
    near = Math.abs(side);
    // Tahtanın ortasına doğru kıvrıl ki yol dışarı taşmasın.
    const inward = -u.y * (SPAN_X / 2 - o.x) + u.x * (SPAN_Y / 2 - o.y) >= 0 ? 1 : -1;
    const turn = Math.abs(side) < 0.1 ? inward : -Math.sign(side);
    via = { x: o.x - u.y * turn * 1.05, y: o.y + u.x * turn * 1.05 };
  }
  const cut = (p: Pt, toward: Pt): Pt => {
    const d = Math.hypot(toward.x - p.x, toward.y - p.y) || 1;
    // Komşu hücrelerde aralık dar: yön oku görünsün diye uçlar plakaların kenarına biner.
    const t = len < 1.8 ? Math.min(trim, 0.56) : trim;
    return { x: p.x + ((toward.x - p.x) / d) * t, y: p.y + ((toward.y - p.y) / d) * t };
  };
  if (!via) return [cut(a, b), cut(b, a)];
  const c = { x: 2 * via.x - (a.x + b.x) / 2, y: 2 * via.y - (a.y + b.y) / 2 };
  const p = cut(a, c);
  const q = cut(b, c);
  return Array.from({ length: 11 }, (_, i) => {
    const k = i / 10;
    return { x: (1 - k) ** 2 * p.x + 2 * k * (1 - k) * c.x + k * k * q.x, y: (1 - k) ** 2 * p.y + 2 * k * (1 - k) * c.y + k * k * q.y };
  });
}
