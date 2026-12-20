import type { Graph, GraphEdge, GraphNode } from "@/lib/engine/types";
import { laneColor } from "@/lib/theme";

export const NODE_WIDTH = 230;
const GAP_X = 56;
const GAP_Y = 40;
const LANE_PAD_TOP = 34;
const LANE_PAD_BOTTOM = 18;
const LANE_GAP = 26;
const MAX_PER_ROW = 6;

/** Düğüm yüksekliğini içeriğine göre tahmin eder. */
export function nodeHeight(n: GraphNode): number {
  let h = 58;
  if (n.sublabel || n.phase) h += 16;
  if (n.tools.length) h += 26 * Math.ceil(n.tools.length / 2);
  return h;
}

export const LANES = [
  { id: "ci", label: "1 · CI — derleme, test ve kod güvenliği", color: laneColor.ci },
  { id: "supply", label: "2 · Paketleme ve tedarik zinciri", color: laneColor.supply },
  { id: "deploy", label: "3 · Dağıtım ve ortam terfisi", color: laneColor.deploy },
  { id: "operate", label: "4 · İşletim", color: laneColor.operate },
] as const;
type LaneId = (typeof LANES)[number]["id"];

const SUPPLY_STAGES = new Set(["container-build", "package", "image-scan", "sbom", "sign", "publish", "gitops-update"]);

function laneOf(n: GraphNode): LaneId {
  if (n.kind === "operate") return "operate";
  if (n.kind === "env" || n.kind === "cd" || n.kind === "gate") return "deploy";
  if (n.kind === "repo" || n.kind === "registry" || (n.stageId && SUPPLY_STAGES.has(n.stageId))) return "supply";
  return "ci";
}

export type LaneBox = {
  id: string;
  label: string;
  color: string;
  x: number;
  y: number;
  width: number;
  height: number;
  /** 3D ızgara için: şeridin ilk global satırı ve satır sayısı. */
  rowStart: number;
  rowCount: number;
  laneIndex: number;
};
/** Düğümün ızgaradaki yeri (3D sahne bunu kullanır). */
export type Cell = { col: number; row: number; laneIndex: number };
export type EdgeHandles = { sourceHandle: "r" | "b"; targetHandle: "l" | "t" | "bt" };

export type Layout = {
  positions: Map<string, { x: number; y: number }>;
  handles: Map<string, EdgeHandles>;
  lanes: LaneBox[];
  cells: Map<string, Cell>;
  cols: number;
};

/**
 * Şeritli yerleşim: her şerit soldan sağa akar, 6 düğümden sonra alt satıra
 * kırılır. Şeritler yukarıdan aşağıya hattın evrelerini izler.
 */
export function layout(graph: Graph): Layout {
  const byLane = new Map<LaneId, GraphNode[]>();
  for (const n of [...graph.nodes].sort((a, b) => a.order - b.order)) {
    const l = laneOf(n);
    byLane.set(l, [...(byLane.get(l) ?? []), n]);
  }

  const positions = new Map<string, { x: number; y: number }>();
  const rowOf = new Map<string, number>(); // global satır numarası
  const cells = new Map<string, Cell>();
  let laneIndex = 0;
  let maxCols = 0;
  const lanes: LaneBox[] = [];
  let y = 0;
  let globalRow = 0;
  let maxWidth = 0;

  for (const lane of LANES) {
    const nodes = byLane.get(lane.id) ?? [];
    if (!nodes.length) continue;
    const top = y;
    const rowStart = globalRow;
    y += LANE_PAD_TOP;
    for (let i = 0; i < nodes.length; i += MAX_PER_ROW) {
      const row = nodes.slice(i, i + MAX_PER_ROW);
      const rowH = Math.max(...row.map(nodeHeight));
      // İşletim şeridi prod ortamının altına hizalanır.
      const offset = lane.id === "operate" ? Math.max(0, (positions.get(prodId(graph))?.x ?? 0) - (row.length - 1) * (NODE_WIDTH + GAP_X)) : 0;
      row.forEach((n, j) => {
        positions.set(n.id, { x: 24 + offset + j * (NODE_WIDTH + GAP_X), y: y + (rowH - nodeHeight(n)) / 2 });
        rowOf.set(n.id, globalRow);
        const col = j + offset / (NODE_WIDTH + GAP_X);
        cells.set(n.id, { col, row: globalRow, laneIndex });
        maxCols = Math.max(maxCols, col + 1);
      });
      maxWidth = Math.max(maxWidth, offset + row.length * (NODE_WIDTH + GAP_X));
      y += rowH + GAP_Y;
      globalRow++;
    }
    y += LANE_PAD_BOTTOM - GAP_Y;
    lanes.push({
      id: lane.id,
      label: lane.label,
      color: lane.color,
      x: 0,
      y: top,
      width: 0,
      height: y - top,
      rowStart,
      rowCount: globalRow - rowStart,
      laneIndex,
    });
    laneIndex++;
    y += LANE_GAP;
  }
  lanes.forEach((l) => (l.width = maxWidth + 24 - GAP_X + 24));

  const handles = new Map<string, EdgeHandles>();
  for (const e of graph.edges) handles.set(e.id, pickHandles(e, rowOf, positions));
  return { positions, handles, lanes, cells, cols: maxCols };
}

const prodId = (g: Graph) => {
  const envs = g.nodes.filter((n) => n.kind === "env");
  return envs[envs.length - 1]?.id ?? "";
};

function pickHandles(
  e: GraphEdge,
  rowOf: Map<string, number>,
  pos: Map<string, { x: number; y: number }>,
): EdgeHandles {
  const rs = rowOf.get(e.source) ?? 0;
  const rt = rowOf.get(e.target) ?? 0;
  if (rt > rs) return { sourceHandle: "b", targetHandle: "t" };
  // Aynı satırda, bitişik olmayan hedefe giden senkronizasyon kenarları
  // satırın altından dolaşır; terfi zincirinin üstüne binmez.
  const sx = pos.get(e.source)?.x ?? 0;
  const tx = pos.get(e.target)?.x ?? 0;
  if (e.kind === "sync" && tx - sx > NODE_WIDTH + GAP_X + 1) return { sourceHandle: "b", targetHandle: "bt" };
  return { sourceHandle: "r", targetHandle: "l" };
}
