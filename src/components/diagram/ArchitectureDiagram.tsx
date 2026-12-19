"use client";

import "@xyflow/react/dist/style.css";
import {
  Background,
  BackgroundVariant,
  Controls,
  MarkerType,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
} from "@xyflow/react";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { toMermaid } from "@/lib/engine/mermaid";
import type { Graph } from "@/lib/engine/types";
import { layout } from "./layout";
import {
  ArchNode,
  edgeColor,
  FlowEdge,
  kindStyle,
  LaneNode,
  type ArchFlowEdge,
  type ArchFlowNode,
  type DiagramMode,
  type LaneFlowNode,
  type SimState,
} from "./parts";

const nodeTypes = { arch: ArchNode, lane: LaneNode };
const edgeTypes = { flow: FlowEdge };

const reducedMotionQuery = "(prefers-reduced-motion: reduce)";
const subscribeMotion = (cb: () => void) => {
  const m = window.matchMedia(reducedMotionQuery);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
};
const useReducedMotion = () =>
  useSyncExternalStore(
    subscribeMotion,
    () => window.matchMedia(reducedMotionQuery).matches,
    () => false,
  );

type Props = { graph: Graph; title: string };

export function ArchitectureDiagram(props: Props) {
  return (
    <ReactFlowProvider>
      <DiagramInner {...props} />
    </ReactFlowProvider>
  );
}

function DiagramInner({ graph, title }: Props) {
  const reducedMotion = useReducedMotion();
  const [chosenMode, setMode] = useState<DiagramMode | null>(null);
  const mode: DiagramMode = chosenMode ?? (reducedMotion ? "static" : "animated");
  const [step, setStep] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [showCode, setShowCode] = useState(false);
  const [copied, setCopied] = useState(false);

  const lay = useMemo(() => layout(graph), [graph]);
  const orderOf = useMemo(() => new Map(graph.nodes.map((n) => [n.id, n.order])), [graph]);
  const maxOrder = useMemo(() => Math.max(...graph.nodes.map((n) => n.order)), [graph]);
  const mermaid = useMemo(() => toMermaid(graph, title), [graph, title]);

  // Akış simülasyonu: düğümler sırasıyla "çalışır"; onay kapılarında biraz beklenir.
  useEffect(() => {
    if (!playing) return;
    const current = step ?? -1;
    if (current > maxOrder) {
      const t = setTimeout(() => setPlaying(false), 0);
      return () => clearTimeout(t);
    }
    const atGate = graph.nodes.some((n) => n.order === current && (n.kind === "gate" || n.gate));
    const t = setTimeout(() => setStep(current + 1), current < 0 ? 50 : atGate ? 1300 : 650);
    return () => clearTimeout(t);
  }, [playing, step, maxOrder, graph]);

  const simOf = (order: number): SimState =>
    step === null ? "idle" : order < step ? "done" : order === step ? "active" : "pending";

  const nodes: (ArchFlowNode | LaneFlowNode)[] = useMemo(
    () => [
      ...lay.lanes.map(
        (l): LaneFlowNode => ({
          id: `lane-${l.id}`,
          type: "lane",
          position: { x: l.x, y: l.y },
          data: { label: l.label, color: l.color, width: l.width, height: l.height },
          draggable: false,
          selectable: false,
          zIndex: -1,
        }),
      ),
      ...graph.nodes.map(
        (n): ArchFlowNode => ({
          id: n.id,
          type: "arch",
          position: lay.positions.get(n.id) ?? { x: 0, y: 0 },
          data: { node: n, mode, sim: simOf(n.order) },
          draggable: false,
        }),
      ),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [graph, lay, mode, step],
  );

  const edges: ArchFlowEdge[] = useMemo(
    () =>
      graph.edges.map((e) => {
        const so = orderOf.get(e.source) ?? 0;
        const to = orderOf.get(e.target) ?? 0;
        return {
          id: e.id,
          source: e.source,
          target: e.target,
          ...lay.handles.get(e.id),
          type: "flow",
          data: {
            kind: e.kind,
            label: e.label,
            mode,
            hot: step !== null && so < step && to === step,
            dim: step !== null && to > step,
          },
          markerEnd: { type: MarkerType.ArrowClosed, color: edgeColor[e.kind], width: 16, height: 16 },
        };
      }),
    [graph, lay, orderOf, mode, step],
  );

  const play = () => {
    setMode("animated");
    setStep(null);
    setPlaying(true);
  };
  const reset = () => {
    setPlaying(false);
    setStep(null);
  };

  const copy = async () => {
    await navigator.clipboard.writeText(mermaid);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  const download = () => {
    const blob = new Blob([mermaid], { type: "text/plain" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${title.toLowerCase().replace(/[^a-z0-9]+/gi, "-")}.mmd`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const done = step !== null && step > maxOrder;

  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-panel">
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2.5">
        <div className="flex rounded-lg bg-ink p-0.5 ring-1 ring-line" role="radiogroup" aria-label="Diyagram görünümü">
          {(["animated", "static"] as const).map((m) => (
            <button
              key={m}
              role="radio"
              aria-checked={mode === m}
              onClick={() => {
                setMode(m);
                if (m === "static") reset();
              }}
              className={`rounded-md px-3 py-1 text-xs font-medium transition ${
                mode === m ? "bg-accent/15 text-accent" : "text-muted hover:text-text"
              }`}
            >
              {m === "animated" ? "● Canlı" : "▭ Düz"}
            </button>
          ))}
        </div>
        {mode === "animated" && (
          <>
            <button
              onClick={playing ? () => setPlaying(false) : play}
              className="rounded-lg bg-accent px-3 py-1 text-xs font-semibold text-ink hover:bg-accent/90"
            >
              {playing ? "❚❚ Duraklat" : done ? "↻ Tekrar oynat" : "▶ Akışı oynat"}
            </button>
            {step !== null && (
              <button onClick={reset} className="rounded-lg px-2 py-1 text-xs text-muted ring-1 ring-line hover:text-text">
                Sıfırla
              </button>
            )}
            {step !== null && (
              <span className="font-mono text-[11px] text-muted">
                adım {Math.min(step + 1, maxOrder + 1)}/{maxOrder + 1}
              </span>
            )}
          </>
        )}
        <div className="ml-auto flex gap-2">
          <button onClick={() => setShowCode((v) => !v)} className="rounded-lg px-2.5 py-1 text-xs text-muted ring-1 ring-line hover:text-text">
            {showCode ? "Kodu gizle" : "Mermaid kodu"}
          </button>
          <button onClick={copy} className="rounded-lg px-2.5 py-1 text-xs text-muted ring-1 ring-line hover:text-text">
            {copied ? "Kopyalandı ✓" : "Kopyala"}
          </button>
          <button onClick={download} className="rounded-lg px-2.5 py-1 text-xs text-muted ring-1 ring-line hover:text-text">
            .mmd indir
          </button>
        </div>
      </div>

      <div className={`relative h-[680px] ${mode === "animated" ? "bg-grid" : ""}`}>
        <ReactFlow
          key={title}
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          fitView
          fitViewOptions={{ padding: 0.06 }}
          minZoom={0.2}
          maxZoom={1.6}
          nodesConnectable={false}
          elementsSelectable={false}
          proOptions={{ hideAttribution: false }}
        >
          <Background variant={BackgroundVariant.Dots} gap={22} size={1} color={mode === "animated" ? "#1d2943" : "#141d31"} />
          <Controls showInteractive={false} position="bottom-left" />
          <MiniMap
            pannable
            zoomable
            position="bottom-right"
            nodeColor={(n) => (n.type === "arch" ? kindStyle[(n as ArchFlowNode).data.node.kind].color : "transparent")}
            maskColor="rgba(7,11,20,0.7)"
          />
        </ReactFlow>
        <Legend />
      </div>

      {showCode && (
        <pre className="max-h-72 overflow-auto border-t border-line bg-ink p-4 font-mono text-[11px] leading-relaxed text-muted">
          {mermaid}
        </pre>
      )}
    </div>
  );
}

function Legend() {
  const items = [
    ["flow", "akış"],
    ["commit", "Git commit"],
    ["sync", "dağıtım / sync"],
    ["promote", "ortam terfisi"],
    ["monitor", "telemetri"],
  ] as const;
  return (
    <div className="pointer-events-none absolute right-3 top-3 flex flex-wrap gap-3 rounded-lg bg-ink/80 px-3 py-1.5 text-[10px] text-muted ring-1 ring-line">
      {items.map(([k, l]) => (
        <span key={k} className="flex items-center gap-1.5">
          <span className="h-[2px] w-4 rounded" style={{ background: edgeColor[k] }} />
          {l}
        </span>
      ))}
      <span className="flex items-center gap-1.5">
        <span className="rounded border border-dashed border-muted px-1 leading-none">öneri</span> önerilen araç
      </span>
    </div>
  );
}
