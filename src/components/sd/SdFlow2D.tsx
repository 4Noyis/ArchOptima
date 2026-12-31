"use client";

import "@xyflow/react/dist/style.css";
import {
  Background,
  BaseEdge,
  EdgeLabelRenderer,
  BackgroundVariant,
  Handle,
  MiniMap,
  Position,
  ReactFlow,
  getSmoothStepPath,
  useReactFlow,
  useViewportStore,
  type Connection,
  type Edge,
  type EdgeProps,
  type Node,
  type NodeChangeset,
  type NodeProps,
} from "@xyflow/react";
import { memo, useEffect, useMemo, useState } from "react";
import { ToolLogo } from "@/components/ToolLogo";
import type { SdNode, SdTool } from "@/lib/schema";
import { edgeKey, edgeMeta, edgeSel, kindMeta, nodeSel, type SdDraft } from "@/lib/sd/model";
import { sdLogo } from "@/lib/sd/logos";
import { mat } from "@/lib/theme";
import { useT } from "@/i18n/context";
import { kindPaths } from "./KindMark";
import { LevelIcon } from "./LevelIcon";
import type { ViewApiRef } from "./viewApi";

/** Izgara karesi (px). Parçanın ölçüsü ve aralıkları karenin katıdır; kenarları hep çizgiye oturur. */
const SQ = 24;
const MAJOR = SQ * 5;
export const COL = SQ * 10;
export const ROW = SQ * 5;
const W = SQ * 8;
const H = SQ * 3;
/** Bu yakınlığın altında küçük yazı okunmaz: parça yalnız işaretini ve adını, büyük yazıyla gösterir. */
const FAR = 0.62;
/** Sığdırırken üst ve solda cetvele de yer kalır. */
const ROOM = { top: "56px", left: "56px", right: "30px", bottom: "30px" } as const;

type CardData = { node: SdNode; tools: Record<string, SdTool>; selected: boolean; dim: boolean; editable: boolean; flag?: "error" | "warn" };
type CardNode = Node<CardData, "sd">;

const Side = ({ pos, id, editable }: { pos: Position; id: string; editable: boolean }) => (
  <>
    <Handle type="target" position={pos} id={`${id}-t`} className="sd-handle" isConnectable={editable} />
    <Handle type="source" position={pos} id={`${id}-s`} className="sd-handle" isConnectable={editable} />
  </>
);

const Card = memo(function Card({ data }: NodeProps<CardNode>) {
  const { node, tools, selected, dim, editable, flag } = data;
  const t = useT();
  const far = useViewportStore((s) => s.transform[2] < FAR);
  const m = kindMeta[node.kind];
  const reps = node.replicas ?? 1;
  const warning = flag && (
    <span className="ml-auto shrink-0" role="img" aria-label={flag === "error" ? t("Hata var") : t("Uyarı var")}>
      <LevelIcon level={flag} size={far ? 28 : 16} />
    </span>
  );
  return (
    <div className="relative" style={{ width: W, height: H, opacity: dim ? 0.38 : 1 }}>
      {/* Çoklu örnek: arkada üst üste kartonlar */}
      {reps > 1 && [2, 1].slice(0, Math.min(2, reps - 1)).map((k) => <div key={k} className="foam absolute inset-0 rounded-cut border border-foam-edge" style={{ transform: `translate(${k * 6}px, ${-k * 6}px)` }} />)}
      <div className={`foam relative flex h-full w-full overflow-hidden rounded-cut ${selected ? "outline-3 outline-offset-2 outline-cutter" : ""}`} title={t(m.hint)}>
        <span className="m-[3px] mr-0 flex shrink-0 flex-col items-center justify-center rounded-[2px] font-condensed text-2xl leading-6 font-semibold text-foam" style={{ background: m.color, width: far ? 48 : 28 }}>
          <svg aria-hidden viewBox="0 0 16 16" width={far ? 34 : 20} height={far ? 34 : 20}>
            <path d={kindPaths[node.kind]} fill="none" stroke={mat.foam} strokeWidth="1.5" />
          </svg>
          {far && reps > 1 && <>×{reps}</>}
        </span>
        {far ? (
          <div className="flex min-w-0 flex-1 items-center gap-1.5 px-2">
            <span className="line-clamp-2 min-w-0 wrap-anywhere font-condensed text-[25px] leading-[27px] font-semibold">{node.label}</span>
            {warning}
          </div>
        ) : (
          <div className="flex min-w-0 flex-1 flex-col justify-center px-2">
            <div className="flex items-center gap-1.5">
              <span className="line-clamp-2 min-w-0 wrap-anywhere font-condensed text-[15px] leading-4 font-semibold">{node.label}</span>
              {reps > 1 && <span className="shrink-0 rounded-cut bg-foam-2 px-1 font-condensed text-xs font-semibold">×{reps}</span>}
              {warning}
            </div>
            <span className="truncate font-condensed text-xs leading-4 font-medium text-ink-muted">{t(m.label)}</span>
            <span className="mt-0.5 flex items-center gap-1 overflow-hidden">
              {node.tools.slice(0, 5).map((id) => (
                <ToolLogo key={id} logo={sdLogo(id, t)} size={14} />
              ))}
              <span className="truncate text-xs leading-4 text-ink-muted">{node.tools.map((id) => tools[id]?.name ?? id).join(", ") || t("araç seçilmedi")}</span>
            </span>
          </div>
        )}
      </div>
      <Side pos={Position.Left} id="l" editable={editable} />
      <Side pos={Position.Right} id="r" editable={editable} />
      <Side pos={Position.Top} id="t" editable={editable} />
      <Side pos={Position.Bottom} id="b" editable={editable} />
    </div>
  );
});

/** Kenardaki sarı cetvel haritayla birlikte kayar ve yakınlaşır: her karede kısa, beş karede bir uzun çizgi ve sayı. */
function Ruler({ side }: { side: "top" | "left" }) {
  const top = side === "top";
  const zoom = useViewportStore((s) => s.transform[2]);
  const start = useViewportStore((s) => s.transform[top ? 0 : 1]);
  const length = useViewportStore((s) => (top ? s.width : s.height));
  const step = MAJOR * zoom;
  const every = step < 34 ? 2 : 1;
  const first = Math.max(0, Math.ceil(-start / step));
  const marks = Array.from({ length: Math.max(0, Math.floor((length - start) / step) - first + 1) }, (_, i) => first + i).filter((i) => i % every === 0);
  const tick = (gap: number, size: number) => (top ? { size: `${gap}px ${size}px`, at: `${start}px 100%` } : { size: `${size}px ${gap}px`, at: `100% ${start}px` });
  const [minor, major] = [tick(SQ * zoom, 5), tick(step, 11)];
  const line = `linear-gradient(${top ? 90 : 180}deg, ${mat.cutter} 1px, transparent 1px)`;
  return (
    <div
      aria-hidden
      className={`pointer-events-none absolute z-4 bg-mat font-condensed text-xs leading-none font-medium text-cutter ${top ? "inset-x-0 top-0 h-[26px] border-b-2" : "inset-y-0 left-0 w-[26px] border-r-2"} overflow-hidden border-cutter`}
      style={{ backgroundImage: `${line}, ${line}`, backgroundSize: `${minor.size}, ${major.size}`, backgroundPosition: `${minor.at}, ${major.at}`, backgroundRepeat: top ? "repeat-x" : "repeat-y" }}
    >
      {marks.map((i) => (
        <span key={i} className="absolute" style={top ? { left: start + i * step + 4, top: 3 } : { top: start + i * step + 4, left: 2 }}>
          {i * 5}
        </span>
      ))}
    </div>
  );
}

type ThreadData = { color: string; width: number; dash?: string; selected: boolean; dim: boolean; k: number };
type ThreadEdge = Edge<ThreadData, "thread">;

/** Okun boyu: çizgi burada biter, üçgenin ucu parçanın kenarına değer. */
const ARROW = 12;
const OUT: Record<Position, [number, number, number]> = { left: [-1, 0, 0], right: [1, 0, 180], top: [0, -1, 90], bottom: [0, 1, -90] };

/** Bağlantı: arenadaki gibi, matın üstünde beyaz karton şerit ve onun üstünde türünün renginde çizgi. */
function Thread({ id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, label, data }: EdgeProps<ThreadEdge>) {
  const { color, width, dash, selected, dim, k } = data!;
  // Tutamaç parçanın kenarından yarım boy taşar: şerit parçanın altından başlasın, okun ucu kenara değsin.
  const [sx, sy] = OUT[sourcePosition];
  const [ox, oy, turn] = OUT[targetPosition];
  const [endX, endY] = [targetX + ox * (ARROW * k - 5), targetY + oy * (ARROW * k - 5)];
  const [path, labelX, labelY] = getSmoothStepPath({ sourceX: sourceX - sx * 9, sourceY: sourceY - sy * 9, sourcePosition, targetX: endX, targetY: endY, targetPosition, borderRadius: 3 * k, offset: 12 });
  const strip = Math.max(10, width + 6) * k;
  const head = (r: number) => `M${ARROW * k + r * 0.4} 0L${-r * 0.3} ${-r}V${r}z`;
  const at = `translate(${endX} ${endY}) rotate(${turn})`;
  return (
    <g opacity={dim ? 0.3 : 1}>
      <g className="thread-strip" fill="none" strokeWidth={strip}>
        {selected && <path className="thread-strip" d={path} stroke={mat.cutter} strokeWidth={strip + 7 * k} />}
        {selected && <path d={head(13 * k)} transform={at} fill={mat.cutter} />}
        <path className="thread-strip" d={path} stroke={mat.foamEdge} transform={`translate(0 ${2.5 * k})`} />
        <path className="thread-strip" d={path} stroke={mat.foam} />
        <path d={head(9.5 * k)} transform={at} fill={mat.foam} />
      </g>
      <path d={head(6 * k)} transform={at} fill={color} />
      <BaseEdge id={id} path={path} className="thread-line" style={{ stroke: color, strokeWidth: width * k, strokeDasharray: dash }} interactionWidth={24} />
      {label && (
        <EdgeLabelRenderer>
          <span
            className={`foam-tag absolute px-1.5 font-condensed font-medium whitespace-nowrap ${k > 1 ? "text-[22px] leading-7" : "text-xs leading-5"}`}
            style={{ transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`, opacity: dim ? 0.38 : 1 }}
          >
            {label}
          </span>
        </EdgeLabelRenderer>
      )}
    </g>
  );
}

const nodeTypes = { sd: Card };
const edgeTypes = { thread: Thread };

/** Bağlantının hangi kenarlardan çıkacağı: iki bileşenin ızgaradaki konumundan. */
function handlesFor(a: SdNode, b: SdNode): { sourceHandle: string; targetHandle: string } {
  const dx = (b.at[0] - a.at[0]) * COL;
  const dy = (b.at[1] - a.at[1]) * ROW;
  if (Math.abs(dx) >= Math.abs(dy) * 0.9) return dx >= 0 ? { sourceHandle: "r-s", targetHandle: "l-t" } : { sourceHandle: "l-s", targetHandle: "r-t" };
  return dy >= 0 ? { sourceHandle: "b-s", targetHandle: "t-t" } : { sourceHandle: "t-s", targetHandle: "b-t" };
}

export function SdFlow2D({
  design,
  tools,
  selected,
  focus,
  flagged,
  editable,
  animated,
  onSelect,
  onMove,
  onConnect,
  apiRef,
}: {
  design: SdDraft;
  tools: Record<string, SdTool>;
  selected: string | null;
  focus: Set<string>;
  /** Denetimin bulduğu en ağır düzey. */
  flagged: Map<string, "error" | "warn">;
  editable: boolean;
  animated: boolean;
  onSelect: (id: string | null) => void;
  onMove: (id: string, at: [number, number]) => void;
  onConnect: (from: string, to: string) => void;
  apiRef: ViewApiRef;
}) {
  const t = useT();
  const rf = useReactFlow();
  const [drag, setDrag] = useState<{ id: string; x: number; y: number } | null>(null);
  const far = useViewportStore((s) => s.transform[2] < FAR);
  const byId = useMemo(() => new Map(design.nodes.map((n) => [n.id, n])), [design.nodes]);
  /** Bütün parçalar ekranda mı? Öyleyse mini harita gerekmez, köşedeki parçayı da örtmez. */
  const whole = useViewportStore(({ transform: [x, y, z], width, height }) =>
    design.nodes.every(({ at: [c, r] }) => c * COL * z + x >= 0 && r * ROW * z + y >= 0 && (c * COL + W) * z + x <= width && (r * ROW + H) * z + y <= height),
  );

  const nodes: CardNode[] = useMemo(
    () =>
      design.nodes.map((n) => ({
        id: n.id,
        type: "sd",
        position: drag?.id === n.id ? { x: drag.x, y: drag.y } : { x: n.at[0] * COL, y: n.at[1] * ROW },
        draggable: editable,
        data: { node: n, tools, selected: selected === nodeSel(n.id), dim: focus.size > 0 && !focus.has(n.id), editable, flag: flagged.get(n.id) },
        ariaLabel: `${t(kindMeta[n.kind].label)}: ${n.label}`,
      })),
    [design.nodes, drag, editable, tools, selected, focus, flagged, t],
  );

  // Uzaktan bakınca şerit ve çizgi de kalınlaşır; yoksa bir pikselin altına iner.
  const k = far ? 1.6 : 1;
  const edges: ThreadEdge[] = useMemo(
    () =>
      design.edges.flatMap((e) => {
        const a = byId.get(e.from);
        const b = byId.get(e.to);
        if (!a || !b) return [];
        const m = edgeMeta[e.kind];
        const sel = selected === edgeSel(e);
        const dim = focus.size > 0 && !(focus.has(e.from) && focus.has(e.to));
        const moves = animated && (e.kind === "async" || e.kind === "data");
        // Düz veri çizgisi akarken de düz görünsün: 40 px'te bir ince ek yeri vardır.
        const dash = m.dash?.split(" ").map((x) => Number(x) * (far ? 2 : 1)).join(" ") ?? (moves ? "37 3" : undefined);
        return [
          {
            id: edgeKey(e),
            source: e.from,
            target: e.to,
            ...handlesFor(a, b),
            type: "thread" as const,
            label: e.label,
            animated: moves,
            data: { color: m.color, width: m.width, dash, selected: sel, dim, k },
            ariaLabel: `${a.label} → ${b.label}: ${t(m.label)}`,
          },
        ];
      }),
    [design.edges, byId, selected, focus, animated, far, k, t],
  );

  useEffect(() => {
    apiRef.current = {
      zoomIn: () => rf.zoomIn({ duration: 200 }),
      zoomOut: () => rf.zoomOut({ duration: 200 }),
      fit: () => rf.fitView({ padding: ROOM, duration: 300 }),
    };
  }, [rf, apiRef]);

  // Seçim değişince seçili öğeyi kadraja al (3D'den gelince de).
  useEffect(() => {
    const ids = [...focus];
    if (!ids.length) return;
    const timer = setTimeout(() => rf.fitView({ nodes: ids.map((id) => ({ id })), padding: 0.6, duration: 300, maxZoom: 1.1 }), 30);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected]);

  const onNodesChange = (changes: NodeChangeset<CardNode>) => {
    for (const c of changes) {
      if (c.type !== "position") continue;
      if (c.dragging && c.position) setDrag({ id: c.id, x: c.position.x, y: c.position.y });
    }
  };

  return (
    <ReactFlow
      nodes={nodes}
      edges={edges}
      nodeTypes={nodeTypes}
      edgeTypes={edgeTypes}
      onNodesChange={onNodesChange}
      onNodeDragStop={(_, n) => {
        setDrag(null);
        onMove(n.id, [Math.max(0, Math.round(n.position.x / COL)), Math.max(0, Math.round(n.position.y / ROW))]);
      }}
      onConnect={(c: Connection) => c.source && c.target && onConnect(c.source, c.target)}
      onNodeClick={(_, n) => onSelect(selected === nodeSel(n.id) ? null : nodeSel(n.id))}
      onEdgeClick={(_, e) => onSelect(selected === `edge:${e.id}` ? null : `edge:${e.id}`)}
      onPaneClick={() => onSelect(null)}
      fitView
      fitViewOptions={{ padding: ROOM }}
      minZoom={0.2}
      maxZoom={2}
      panOnDrag={[0, 1]}
      nodesConnectable={editable}
      nodesDraggable={editable}
      elementsSelectable={false}
      deleteKeyCode={null}
      connectionRadius={36}
      style={{ background: "transparent" }}
      aria-label={t("2D sistem tasarımı haritası")}
      proOptions={{ hideAttribution: false }}
    >
      <Background id="squares" variant={BackgroundVariant.Lines} gap={SQ} lineWidth={0.5} color={mat.line} />
      <Background id="majors" variant={BackgroundVariant.Lines} gap={MAJOR} lineWidth={1} color={mat.line} />
      <Ruler side="left" />
      <Ruler side="top" />
      {!whole && (
        <MiniMap
          className="max-sm:!hidden"
          pannable
          zoomable
          position="bottom-right"
          ariaLabel={t("Mini harita")}
          nodeColor={mat.foam}
          nodeBorderRadius={2}
          maskColor={`${mat.mat}99`}
          maskStrokeColor={mat.cutter}
          maskStrokeWidth={2}
          style={{ width: 156, height: 104 }}
        />
      )}
    </ReactFlow>
  );
}
