/** Bölüm sonundan tasarım masasına: kazanılan tahta aynı mimariyi verir, masadaki değişiklikler sorulmadan silinmez. */
import fs from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { boardKey, draftKey, keepBoard, openBoard } from "@/components/sd/arenaBoard";
import { clash, GRID_2D, GRID_3D, passes, routeAll, type Pt, type Route } from "@/components/sd/routes";
import { makeT } from "@/i18n/core";
import { en } from "@/i18n/en";
import { catalog } from "@/lib/catalog/client";
import { CLIENT_ID, type Board } from "@/lib/game/board";
import { SPECS, type ComponentKind } from "@/lib/game/components";
import { LEVELS } from "@/lib/game/levels";
import { isScenario, scenarioById, SCENARIOS, TUTORIAL } from "@/lib/game/scenario";
import { SdEdgeSchema, SdNodeSchema } from "@/lib/schema";
import { designFromBoard, PARTS } from "@/lib/sd/from-arena";
import { lintDesign, type SdDraft } from "@/lib/sd/model";
import { arenaDesignParams } from "@/views/ArenaDesignPage";
import { bestDial, boardOf, designOf, finalBuild } from "./kit";

const tools = catalog.sdTools;
const won = (id: string) => boardOf(id, finalBuild(id, designOf(id).run));
const drawn = (id: string, board = won(id)) => designFromBoard(scenarioById(id), board, bestDial(id));
const find = (d: SdDraft, label: string) => d.nodes.find((n) => n.label === label)!;
/** Klasik bölümün (öğretici, blog) elle kurulan tahtası. */
const classic: Board = {
  nodes: ([[CLIENT_ID, "client", [0, 2]], ["nginx-1", "nginx", [2, 2]], ["node-1", "node", [3, 1]], ["node-2", "node", [3, 2]], ["node-3", "node", [3, 3]], ["postgres-1", "postgres", [5, 3]], ["replica-1", "replica", [6, 3]]] as [string, ComponentKind, [number, number]][])
    .map(([id, kind, at]) => ({ id, kind, at, boughtWave: 0, paid: 0 })),
  links: [[CLIENT_ID, "nginx-1"], ["nginx-1", "node-1"], ["nginx-1", "node-2"], ["nginx-1", "node-3"], ["node-1", "postgres-1"], ["node-2", "postgres-1"], ["node-3", "postgres-1"], ["postgres-1", "replica-1"]].map(([from, to]) => ({ from, to })),
};

describe("arena parçasının masadaki karşılığı", () => {
  it.each(Object.entries(PARTS))("%s: aracı katalogda var ve o türde kullanılabiliyor", (id, { kind, tool }) => {
    expect(SPECS[id as ComponentKind]).toBeDefined();
    if (tool) expect(tools[tool]?.kinds, tool).toContain(kind);
  });
});

describe.each(Object.keys(LEVELS))("%s: örnek kurulum masada", (id) => {
  const board = won(id);
  const d = drawn(id, board);

  it("her parça ve her bağlantı çizimde, fazlası yok", () => {
    expect(d.nodes.reduce((sum, n) => sum + (n.replicas ?? 1), 0)).toBe(board.nodes.length);
    d.nodes.forEach((n) => expect(SdNodeSchema.safeParse(n).success, n.id).toBe(true));
    d.edges.forEach((e) => expect(SdEdgeSchema.safeParse(e).success, `${e.from} → ${e.to}`).toBe(true));
    // Bağlantı, uçlarındaki örneklerin çarpımı kadar arena bağlantısının yerini tutar.
    const count = new Map(d.nodes.map((n) => [n.id, n.replicas ?? 1]));
    expect(d.edges.reduce((sum, e) => sum + count.get(e.from)! * count.get(e.to)!, 0)).toBe(board.links.length);
    expect(new Set(d.edges.map((e) => `${e.from}->${e.to}`)).size).toBe(d.edges.length);
    expect(new Set(d.nodes.map((n) => n.at.join())).size).toBe(d.nodes.length);
    expect(new Set(d.nodes.map((n) => n.label)).size).toBe(d.nodes.length);
  });
  it("masanın denetimi hata bulmaz; tek uyarı, boşaltanı olmayan ölü mektup kuyruğudur", () => {
    const bad = lintDesign(d, tools).filter((l) => l.level !== "info");
    expect(bad.filter((l) => l.level === "error")).toEqual([]);
    expect(bad.flatMap((l) => l.nodes).filter((n) => !n.startsWith("dlq"))).toEqual([]);
  });
  it.each([["2B harita", GRID_2D], ["3B sahne", GRID_3D]] as const)("%s: bağlantılar üst üste binmez, parçaların arkasından geçmez", (_, g) => {
    const boxes = new Map(d.nodes.map((n): [string, Pt] => [n.id, { x: n.at[0] * g.col, y: n.at[1] * g.row }]));
    const routes = routeAll(boxes, d.edges, g) as Route[];
    routes.forEach((r, i) => {
      const { from, to } = d.edges[i];
      routes.slice(0, i).forEach((q) => expect(clash(r.pts, q.pts).along, `${from} → ${to}`).toBeLessThan(0.01));
      boxes.forEach((o, n) => n !== from && n !== to && expect(passes(r.pts, o, g), `${from} → ${to}, ${n} arkasından`).toBe(false));
    });
  });
  it("İngilizcede Türkçe metin kalmaz", () => {
    const e = designFromBoard(scenarioById(id), board, bestDial(id), makeT(en));
    expect(JSON.stringify([e.title, e.nodes.map((n) => [n.label, n.note])])).not.toMatch(/[çğıöşüÇĞİÖŞÜ]/);
  });
});

describe("çizim", () => {
  it("aynı işi yapan parçalar tek kartta toplanır, replika kopyaladığının türünü alır, boş sütunlar kapanır", () => {
    const d = designFromBoard(TUTORIAL, classic, "");
    expect(d.nodes.map((n) => [n.label, n.kind, n.tools, n.replicas ?? 1, n.at])).toEqual([
      ["İstemciler", "client", [], 1, [0, 0]],
      ["Nginx", "lb", ["nginx"], 1, [1, 0]],
      ["Node.js sunucu", "service", [], 3, [2, 0]],
      ["PostgreSQL", "sql", ["postgresql"], 1, [3, 1]],
      ["Okuma replikası", "sql", ["postgresql"], 1, [4, 1]],
    ]);
    expect(d.edges.map((e) => [e.from, e.to, e.kind])).toEqual([["client", "nginx-1", "sync"], ["nginx-1", "node-2", "sync"], ["node-2", "postgres-1", "sync"], ["postgres-1", "replica-1", "replication"]]);
  });
  it("başka parçaya bağlı olan ayrı kartta ve numarayla durur; boştaki parça da kaybolmaz", () => {
    const b: Board = { nodes: [...classic.nodes, { id: "redis-1", kind: "redis", at: [5, 0], boughtWave: 0, paid: 0 }, { id: "kafka-1", kind: "kafka", at: [6, 0], boughtWave: 0, paid: 0 }], links: [...classic.links, { from: "node-1", to: "redis-1" }] };
    const d = designFromBoard(TUTORIAL, b, "");
    expect(d.nodes.filter((n) => n.kind === "service").map((n) => [n.label, n.replicas ?? 1])).toEqual([["Node.js sunucu #1", 1], ["Node.js sunucu #2", 2]]);
    expect(find(d, "Apache Kafka")).toBeDefined();
    expect(lintDesign(d, tools).some((l) => l.level === "info" && l.nodes.includes("kafka-1"))).toBe(true);
  });
  it("seçilen ayar, durduğu parçanın notunda yazar", () => {
    const d = designFromBoard(scenarioById("weather-api"), won("weather-api"), "1h");
    expect(find(d, "Cloudflare CDN").note).toBe("Arenada seçtiğiniz ayar: CDN'de saklama süresi → 1 saat.");
    expect(designFromBoard(scenarioById("weather-api"), won("weather-api"), "bilinmeyen").nodes.some((n) => n.note?.includes("ayar"))).toBe(false);
  });
  it("on parçadan fazlası iki karta bölünür: kartta en çok 9 yazar", () => {
    const many: Board = { nodes: [classic.nodes[0], ...Array.from({ length: 11 }, (_, i) => ({ id: `go-${i + 1}`, kind: "go" as const, at: [1 + (i % 6), i < 6 ? 0 : 1] as [number, number], boughtWave: 0, paid: 0 }))], links: [] };
    expect(designFromBoard(TUTORIAL, many, "").nodes.map((n) => n.replicas ?? 1)).toEqual([1, 9, 2]);
  });
});

describe("masaya bırakılan tahta", () => {
  const store = new Map<string, string>();
  beforeEach(() => {
    store.clear();
    vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) });
  });
  afterEach(() => void vi.unstubAllGlobals());
  const no = vi.fn(() => false);
  const id = "chat";
  const other = boardOf(id, { envoy: 1, go: 2, cassandra: 1 });

  it("kaydedilen tahta aynı çizimi verir", () => {
    expect(keepBoard(id, won(id), bestDial(id), no)).toBe(true);
    const kept = openBoard(store.get(boardKey(id))!, scenarioById(id))!;
    expect(designFromBoard(scenarioById(id), kept.board, kept.dial)).toEqual(drawn(id));
    expect(no).not.toHaveBeenCalled();
  });
  it("aynı tahta yeniden açılırsa değişiklikler kalır; ödenen para ve alındığı dalga farkı sayılmaz", () => {
    keepBoard(id, won(id), "", no);
    store.set(draftKey(id), "düzenlenmiş");
    const again = { ...won(id), nodes: won(id).nodes.map((n) => ({ ...n, paid: 40, boughtWave: 3 })) };
    expect(keepBoard(id, again, "", no)).toBe(true);
    expect(store.get(draftKey(id))).toBe("düzenlenmiş");
    expect(no).not.toHaveBeenCalled();
  });
  it("değişiklik varken başka tahta gelirse sorar: hayırda hiçbir şey değişmez, evette yenisi gelir", () => {
    keepBoard(id, won(id), "", no);
    store.set(draftKey(id), "düzenlenmiş");
    const before = new Map(store);
    expect(keepBoard(id, other, "", () => false)).toBe(false);
    expect(store).toEqual(before);
    expect(keepBoard(id, other, "", () => true)).toBe(true);
    expect(store.has(draftKey(id))).toBe(false);
    expect(openBoard(store.get(boardKey(id))!, scenarioById(id))!.board.nodes).toHaveLength(other.nodes.length);
  });
  it("boş tuvaldeki ve şablonlardaki çizimlere dokunmaz", () => {
    store.set("archoptima.sd.v1.custom", "benim");
    store.set("archoptima.sd.v1.chat-system", "benim");
    keepBoard(id, won(id), "", no);
    expect(store.get("archoptima.sd.v1.custom")).toBe("benim");
    expect(store.get("archoptima.sd.v1.chat-system")).toBe("benim");
  });
  it("bozuk ya da başka bölüme ait kayıt açılmaz", () => {
    keepBoard(id, won(id), "", no);
    for (const raw of [null, "", "{", "null", "[]", '{"board":{}}']) expect(openBoard(raw, scenarioById(id)), String(raw)).toBeNull();
    expect(openBoard(store.get(boardKey(id))!, scenarioById("video"))).toBeNull();
  });
  it("depolama kapalıysa oyun durmaz", () => {
    vi.stubGlobal("localStorage", { getItem: () => { throw new Error("kapalı"); } });
    expect(keepBoard(id, won(id), "", no)).toBe(true);
  });
});

it("her bölümün masa sayfası iki dilde de var, şablon adresleriyle çakışmaz", () => {
  const ids = arenaDesignParams().map((p) => p.level);
  expect(ids).toEqual([TUTORIAL.id, ...SCENARIOS.map((s) => s.id)]);
  expect(ids.every(isScenario)).toBe(true);
  for (const root of ["src/app/(tr)", "src/app/en"]) expect(fs.existsSync(`${root}/system-design/arena/[level]/page.tsx`)).toBe(true);
  expect(catalog.sdDesigns.map((d) => d.id)).not.toContain("arena");
});
