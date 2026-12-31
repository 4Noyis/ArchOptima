/**
 * 3B tahtadaki parça etiketleri birbirine binmez: yer varsa ad ve doluluk yazar, darsa önce doluluk, sonra ad düşer ve
 * yalnız durum işareti kalır. Seçili ve sorunlu parçalar yeri önce alır. Kalan adlar yakınlaşınca ya da parçayı seçince görünür.
 */
export type Size = "mark" | "name" | "full";
/** `x` etiketin ortası, `y` üst kenarıdır (px). */
export type Tag = { x: number; y: number; h: number; w: Record<Size, number>; prio: number };
export type Placed = { size: Size; dx: number; dy: number };

/** İki etiketin arasında kalan en az boşluk. */
const GAP = 2;
/** Etiket parçasından ayrılmadan bu kadar kayabilir; en yakın yer önce denenir. */
const shifts = (dys: number[]) =>
  [0, -8, 8, -16, 16, -24, 24].flatMap((dx) => dys.map((dy) => ({ dx, dy }))).sort((a, b) => Math.hypot(a.dx, a.dy * 1.5) - Math.hypot(b.dx, b.dy * 1.5));
const NAME_SHIFTS = shifts([0, 6, -6, 12, -12]);
/** Küçük işaret, üstüne gelen etiketin altına ya da üstüne de çıkabilir. */
const MARK_SHIFTS = shifts([0, 6, -6, 12, -12, 18, -18, 24, -24]);

/** Bu öncelikteki (seçili) parça adını hep tam yazar; komşu işaretler yana kayar. */
export const SELECTED = 3;

export function placeLabels(tags: readonly Tag[]): Placed[] {
  const out: Placed[] = tags.map((t) => ({ size: t.prio >= SELECTED ? "full" : "mark", dx: 0, dy: 0 }));
  const hits = (i: number, p: Placed, j: number) => {
    const [t, o, q] = [tags[i], tags[j], out[j]];
    return i !== j && Math.abs(t.x + p.dx - o.x - q.dx) < (t.w[p.size] + o.w[q.size]) / 2 + GAP && t.y + p.dy < o.y + q.dy + o.h + GAP && o.y + q.dy < t.y + p.dy + t.h + GAP;
  };
  const spot = (i: number, size: Size) => (size === "mark" ? MARK_SHIFTS : NAME_SHIFTS).map((s) => ({ size, ...s })).find((p) => !tags.some((_, j) => hits(i, p, j)));
  const order = tags.map((_, i) => i).filter((i) => out[i].size === "mark").sort((a, b) => tags[b].prio - tags[a].prio || a - b);
  for (const i of order) if (tags.some((_, j) => hits(i, out[i], j))) out[i] = spot(i, "mark") ?? out[i];
  // Önce herkes adını yazmayı dener, sonra yer kalırsa doluluğunu.
  for (const size of ["name", "full"] as const)
    for (const i of order) if (size === "name" || out[i].size === "name") out[i] = spot(i, size) ?? out[i];
  return out;
}
