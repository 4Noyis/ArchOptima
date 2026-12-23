"use client";

import "@xyflow/react/dist/style.css";
import {
  Background,
  BackgroundVariant,
  Handle,
  MarkerType,
  MiniMap,
  Position,
  ReactFlow,
  useReactFlow,
  type Connection,
  type Edge,
  type Node,
  type NodeChangeset,
  type NodeProps,
} from "@xyflow/react";
import { memo, useEffect, useMemo, useState } from "react";
import { ToolLogo } from "@/components/ToolLogo";
import type { SdNode, SdTool } from "@/lib/schema";
import { edgeKey, edgeMeta, edgeSel, kindMeta, nodeSel, type SdDraft } from "@/lib/sd/model";
import { sdLogo } from "@/lib/sd/logos";
import { useT } from "@/i18n/context";
import type { ViewApiRef } from "@/components/diagram/viewApi";

export const COL = 240;
export const ROW = 116;
const W = 188;
const H = 74;

type CardData = { node: SdNode; tools: Record<string, SdTool>; selected: boolean; dim: boolean; editable: boolean; flagged: boolean };
type CardNode = Node<CardData, "sd">;

const Side = ({ pos, id, editable }: { pos: Position; id: string; editable: boolean }) => (
  <>
    <Handle type="target" position={pos} id={`${id}-t`} className="sd-handle" isConnectable={editable} />
    <Handle type="source" position={pos} id={`${id}-s`} className="sd-handle" isConnectable={editable} />
  </>
);

const Card = memo(function Card({ data }: NodeProps<CardNode>) {
  const { node, tools, selected, dim, editable, flagged } = data;
  const t = useT();
  const m = kindMeta[node.kind];
  const reps = node.replicas ?? 1;
  return (
    <div className="relative" style={{ width: W, height: H, opacity: dim ? 0.38 : 1 }}>
      {/* Çoklu örnek: arkada üst üste kartlar */}
      {reps > 1 &&
        [2, 1].slice(0, Math.min(2, reps - 1)).map((k) => (
          <div key={k} className="absolute rounded-lg border border-line bg-card" style={{ inset: 0, transform: `translate(${k * 5}px, ${-k * 5}px)` }} />
        ))}
      <div
        className={`relative flex h-full w-full overflow-hidden rounded-lg border bg-card shadow-paper ${selected ? "border-accent ring-2 ring-accent" : "border-line"}`}
        title={t(m.hint)}
      >
        <div className="w-1.5 shrink-0" style={{ background: m.color }} />
        <div className="min-w-0 flex-1 px-2.5 py-1.5">
          <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide" style={{ color: m.color }}>
            <span className="truncate">{t(m.label)}</span>
            {reps > 1 && <span className="rounded bg-sand px-1 font-mono text-[10px] text-muted">×{reps}</span>}
            {flagged && (
              <span className="ml-auto text-[11px] text-[#a04020]" aria-label={t("Uyarı var")}>
                ▲
              </span>
            )}
          </div>
          <div className="truncate text-[13px] font-semibold leading-snug text-text">{node.label}</div>
          <div className="mt-0.5 flex items-center gap-1 overflow-hidden">
            {node.tools.slice(0, 5).map((id) => (
              <ToolLogo key={id} logo={sdLogo(id, t)} size={14} />
            ))}
            <span className="truncate text-[11px] text-muted">{node.tools.map((id) => tools[id]?.name ?? id).join(" · ") || t("araç seçilmedi")}</span>
          </div>
        </div>
      </div>
      <Side pos={Position.Left} id="l" editable={editable} />
      <Side pos={Position.Right} id="r" editable={editable} />
      <Side pos={Position.Top} id="t" editable={editable} />
      <Side pos={Position.Bottom} id="b" editable={editable} />
    </div>
  );
});

const nodeTypes = { sd: Card };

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
  flagged: Set<string>;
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
  const byId = useMemo(() => new Map(design.nodes.map((n) => [n.id, n])), [design.nodes]);

  const nodes: CardNode[] = useMemo(
    () =>
      design.nodes.map((n) => ({
        id: n.id,
        type: "sd",
        position: drag?.id === n.id ? { x: drag.x, y: drag.y } : { x: n.at[0] * COL, y: n.at[1] * ROW },
        draggable: editable,
        data: { node: n, tools, selected: selected === nodeSel(n.id), dim: focus.size > 0 && !focus.has(n.id), editable, flagged: flagged.has(n.id) },
        ariaLabel: `${t(kindMeta[n.kind].label)}: ${n.label}`,
      })),
    [design.nodes, drag, editable, tools, selected, focus, flagged, t],
  );

  const edges: Edge[] = useMemo(
    () =>
      design.edges.flatMap((e) => {
        const a = byId.get(e.from);
        const b = byId.get(e.to);
        if (!a || !b) return [];
        const m = edgeMeta[e.kind];
        const sel = selected === edgeSel(e);
        const dim = focus.size > 0 && !(focus.has(e.from) && focus.has(e.to));
        return [
          {
            id: edgeKey(e),
            source: e.from,
            target: e.to,
            ...handlesFor(a, b),
            type: "smoothstep",
            label: e.label,
            animated: animated && (e.kind === "async" || e.kind === "data"),
            style: { stroke: m.color, strokeWidth: sel ? 3.5 : 2, strokeDasharray: m.dashed ? "6 4" : undefined, opacity: dim ? 0.25 : 1 },
            labelStyle: { fontSize: 11, fill: "#2e2823" },
            labelBgStyle: { fill: "#fbf8f2" },
            labelBgPadding: [4, 2] as [number, number],
            markerEnd: { type: MarkerType.ArrowClosed, color: m.color, width: 16, height: 16 },
            ariaLabel: `${a.label} → ${b.label}: ${t(m.label)}`,
          },
        ];
      }),
    [design.edges, byId, selected, focus, animated, t],
  );

  useEffect(() => {
    apiRef.current = {
      zoomIn: () => rf.zoomIn({ duration: 200 }),
      zoomOut: () => rf.zoomOut({ duration: 200 }),
      fit: () => rf.fitView({ padding: 0.15, duration: 300 }),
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
      fitViewOptions={{ padding: 0.15 }}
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
      <Background variant={BackgroundVariant.Dots} gap={20} size={1.6} color="#c9b8a0" />
      <MiniMap
        className="max-sm:!hidden"
        pannable
        zoomable
        position="bottom-right"
        ariaLabel={t("Mini harita")}
        nodeColor={(n) => kindMeta[(n as CardNode).data.node.kind].color}
        maskColor="rgba(245,239,228,0.7)"
      />
    </ReactFlow>
  );
}
