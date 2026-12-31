import { describe, expect, it } from "vitest";
import { catalog } from "@/lib/catalog/client";
import { clash, GRID_2D, GRID_3D, LANE, passes, routeAll, type Grid, type Pt, type Route } from "@/components/sd/routes";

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
