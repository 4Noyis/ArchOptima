import { describe, expect, it } from "vitest";
import { catalog } from "@/lib/catalog/client";
import { clash, GRID_2D, GRID_3D, LANE, passes, routeAll, textWidth, type Box, type Grid, type Pt, type Route } from "@/components/sd/routes";

/** Tasarım masasında her bağlantı kendi yolundan gider: aynı yolu paylaşan iki çizgi tek çizgi gibi görünür. */
const grids: [string, Grid][] = [["2B harita", GRID_2D], ["3B sahne", GRID_3D]];
const lay = (nodes: Record<string, [number, number]>, g: Grid) => new Map(Object.entries(nodes).map(([id, [x, y]]): [string, Pt] => [id, { x: x * g.col, y: y * g.row }]));
/** Nokta kutunun kenarında mı? */
const onEdge = (p: Pt, o: Pt, g: Grid) => {
  const [x, y] = [p.x - o.x, p.y - o.y];
  const near = (a: number, b: number) => Math.abs(a - b) < 1e-6;
  return x >= -1e-6 && x <= g.w + 1e-6 && y >= -1e-6 && y <= g.h + 1e-6 && (near(x, 0) || near(x, g.w) || near(y, 0) || near(y, g.h));
};

describe.each(grids)("bağlantı yolları: %s", (_, g) => {
  it.each(catalog.sdDesigns.map((d) => [d.id, d] as const))("%s: üst üste binen ya da başka parçanın arkasından geçen yok", (_id, d) => {
    const boxes = lay(Object.fromEntries(d.nodes.map((n) => [n.id, [n.at[0], n.at[1]]])), g);
    const routes = routeAll(boxes, d.edges, g) as Route[];
    routes.forEach((r, i) => {
      const { from, to } = d.edges[i];
      expect(onEdge(r.pts[0], boxes.get(from)!, g), `${from} → ${to} başı`).toBe(true);
      expect(onEdge(r.pts.at(-1)!, boxes.get(to)!, g), `${from} → ${to} ucu`).toBe(true);
      routes.slice(0, i).forEach((q, j) => expect(clash(r.pts, q.pts).along, `${from} → ${to} ile ${d.edges[j].from} → ${d.edges[j].to}`).toBeLessThan(0.01));
      boxes.forEach((o, id) => id !== from && id !== to && expect(passes(r.pts, o, g), `${from} → ${to}, ${id} arkasından`).toBe(false));
    });
  });

  it("karşılıklı iki bağlantı ayrı durur", () => {
    const [a, b] = routeAll(lay({ a: [0, 0], b: [1, 0] }, g), [{ from: "a", to: "b" }, { from: "b", to: "a" }], g) as Route[];
    expect(clash(a.pts, b.pts).along).toBe(0);
    expect(Math.abs(a.pts[0].y - b.pts.at(-1)!.y)).toBeGreaterThanOrEqual(LANE - 1e-6);
  });

  it("aradaki parçanın çevresinden dolanır", () => {
    const boxes = lay({ a: [0, 0], b: [1, 0], c: [2, 0] }, g);
    const [r] = routeAll(boxes, [{ from: "a", to: "c" }], g) as Route[];
    expect(passes(r.pts, boxes.get("b")!, g)).toBe(false);
  });

  it("ucu olmayan bağlantıyı atlar", () => {
    expect(routeAll(lay({ a: [0, 0] }, g), [{ from: "a", to: "yok" }], g)).toEqual([null]);
  });
});

/** Haritanın yakın ve uzak yazısı (px); bir kare 24 px'tir. */
const sizes: [string, number, number][] = [["yakın", 13, 20], ["uzak", 22, 28]];
type Rect = { x0: number; x1: number; y0: number; y1: number };
const hit = (a: Rect, b: Rect) => Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 1e-6 && Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > 1e-6;
const around = (p: Pt, w: number, h: number): Rect => ({ x0: p.x - w / 2, x1: p.x + w / 2, y0: p.y - h / 2, y1: p.y + h / 2 });
const g = GRID_2D;

describe.each(sizes)("bağlantı yazıları: %s görünüm", (_, size, line) => {
  const place = (boxes: Map<string, Box>, edges: { from: string; to: string; label?: string }[]) => {
    const text = edges.map((e) => (e.label ? { w: (textWidth(e.label) * size + 12) / 24, h: line / 24 } : undefined));
    const routes = routeAll(boxes, edges.map((e, i) => ({ ...e, text: text[i] })), g) as Route[];
    return routes.flatMap((r, i) => (text[i] ? [{ r, name: edges[i].label!, box: around(r.label, text[i].w, text[i].h) }] : []));
  };
  const cardsOf = (boxes: Map<string, Box>) => [...boxes.values()].map((o): Rect => ({ x0: o.x, x1: o.x + g.w + (o.over ?? 0), y0: o.y - (o.over ?? 0), y1: o.y + g.h }));

  it.each(catalog.sdDesigns.map((d) => [d.id, d] as const))("%s: hiçbiri parçanın arkasında, öbür yazının ya da okun üstünde değil", (_id, d) => {
    const boxes = new Map(d.nodes.map((n): [string, Box] => [n.id, { x: n.at[0] * g.col, y: n.at[1] * g.row, over: (n.replicas ?? 1) > 1 ? 0.5 : 0 }]));
    const texts = place(boxes, d.edges);
    texts.forEach(({ r, name, box }, i) => {
      expect(cardsOf(boxes).some((c) => hit(box, c)), `${name}: parçanın arkasında`).toBe(false);
      expect(texts.slice(0, i).filter((o) => hit(box, o.box)).map((o) => o.name), `${name}: başka yazının üstünde`).toEqual([]);
      expect(hit(box, around(r.pts.at(-1)!, 0.6, 0.6)), `${name}: okun üstünde`).toBe(false);
      // Sap çizgiden dik çıkar ve yazıya değer.
      if (r.stem) expect(r.stem.x >= box.x0 && r.stem.x <= box.x1, `${name}: sapı yazıya değmiyor`).toBe(true);
    });
  });

  it("iki parçanın arasına sığmayan yazı saplı olarak boşluğa çıkar, sığan çizgisinde kalır", () => {
    const boxes = lay({ a: [0, 0], b: [1, 0], c: [3, 0] }, g);
    const [long, short] = place(boxes, [{ from: "a", to: "b", label: "uygun sohbet sunucusu" }, { from: "b", to: "c", label: "yaz" }]);
    expect(long.r.stem).toBeDefined();
    expect(cardsOf(boxes).some((c) => hit(long.box, c))).toBe(false);
    expect(short.r.stem).toBeUndefined();
    expect(short.r.label.y).toBeCloseTo(short.r.pts[0].y);
  });

  it("karşılıklı iki bağlantının yazıları ayrı yanlara çıkar", () => {
    const [p, q] = place(lay({ a: [0, 1], b: [1, 1] }, g), [{ from: "a", to: "b", label: "çevrimdışı cihaz" }, { from: "b", to: "a", label: "yeniden bağlanınca" }]);
    expect(Math.sign(p.r.label.y - p.r.pts[0].y)).toBe(Math.sign(p.r.pts[0].y - q.r.pts[0].y));
    expect(Math.sign(q.r.label.y - q.r.pts[0].y)).toBe(Math.sign(q.r.pts[0].y - p.r.pts[0].y));
  });
});
