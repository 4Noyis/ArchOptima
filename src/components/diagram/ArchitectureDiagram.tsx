"use client";

import "@xyflow/react/dist/style.css";
import { Background, BackgroundVariant, Controls, MarkerType, MiniMap, ReactFlow, ReactFlowProvider } from "@xyflow/react";
import dynamic from "next/dynamic";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { toMermaid } from "@/lib/engine/mermaid";
import type { Graph, Recommendation } from "@/lib/engine/types";
import { layout, type Layout } from "./layout";
import { nodeInfo } from "./nodeInfo";
import { NodeInfoPanel } from "./NodeInfoPanel";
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

const Topology3D = dynamic(() => import("../diagram3d/Topology3D"), {
  ssr: false,
  loading: () => <div className="grid h-full place-items-center text-sm text-muted">3D sahne hazırlanıyor…</div>,
});

const nodeTypes = { arch: ArchNode, lane: LaneNode };
const edgeTypes = { flow: FlowEdge };

const reducedMotionQuery = "(prefers-reduced-motion: reduce)";
const subscribeMotion = (cb: () => void) => {
  const m = window.matchMedia(reducedMotionQuery);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
};
const useReducedMotion = () =>
  useSyncExternalStore(subscribeMotion, () => window.matchMedia(reducedMotionQuery).matches, () => false);

type View = "3d" | "2d";
type Props = { rec: Recommendation };

export function ArchitectureDiagram({ rec }: Props) {
  const { graph } = rec;
  const title = rec.pattern.name;
  const runtime = rec.delivery.runtime;
  const [selected, setSelected] = useState<string | null>(null);
  const info = useMemo(() => (selected ? nodeInfo(rec, selected) : null), [rec, selected]);
  const reducedMotion = useReducedMotion();
  const [chosenView, setView] = useState<View | null>(null);
  const [chosenMode, setMode] = useState<DiagramMode | null>(null);
  const view: View = chosenView ?? (reducedMotion ? "2d" : "3d");
  const mode: DiagramMode = chosenMode ?? (reducedMotion ? "static" : "animated");
  const [step, setStep] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [showCode, setShowCode] = useState(false);
  const [copied, setCopied] = useState(false);
  const [camKey, setCamKey] = useState(0);

  const lay = useMemo(() => layout(graph), [graph]);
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
    <div className="overflow-hidden rounded-2xl border border-line bg-panel shadow-paper">
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2.5">
        <Toggle
          label="Boyut"
          value={view}
          options={[
            ["3d", "◆ 3D"],
            ["2d", "▭ 2D"],
          ]}
          onChange={(v) => setView(v as View)}
        />
        <Toggle
          label="Görünüm"
          value={mode}
          options={[
            ["animated", "● Canlı"],
            ["static", "○ Düz"],
          ]}
          onChange={(v) => {
            setMode(v as DiagramMode);
            if (v === "static") reset();
          }}
        />
        <button
          onClick={playing ? () => setPlaying(false) : play}
          className="rounded-lg bg-accent px-3 py-1 text-xs font-semibold text-ink shadow-paper hover:bg-accent-deep"
        >
          {playing ? "❚❚ Duraklat" : done ? "↻ Tekrar oynat" : "▶ Akışı oynat"}
        </button>
        {step !== null && (
          <>
            <button onClick={reset} className="rounded-lg px-2 py-1 text-xs text-muted ring-1 ring-line hover:text-text">
              Sıfırla
            </button>
            <span className="font-mono text-[11px] text-muted">
              adım {Math.min(step + 1, maxOrder + 1)}/{maxOrder + 1}
            </span>
          </>
        )}
        <div className="ml-auto flex gap-2">
          {view === "3d" && <ToolbarButton onClick={() => setCamKey((k) => k + 1)}>Kamerayı sıfırla</ToolbarButton>}
          <ToolbarButton onClick={() => setShowCode((v) => !v)}>{showCode ? "Kodu gizle" : "Mermaid kodu"}</ToolbarButton>
          <ToolbarButton onClick={copy}>{copied ? "Kopyalandı ✓" : "Kopyala"}</ToolbarButton>
          <ToolbarButton onClick={download}>.mmd indir</ToolbarButton>
        </div>
      </div>

      <div className="notebook relative h-[680px]">
        {view === "3d" ? (
          <Topology3D
            key={`${title}-${camKey}`}
            graph={graph}
            lay={lay}
            step={step}
            animated={mode === "animated"}
            runtime={runtime}
            selected={selected}
            onSelect={setSelected}
          />
        ) : (
          <ReactFlowProvider>
            <Flow2D graph={graph} lay={lay} mode={mode} step={step} title={title} onSelect={setSelected} />
          </ReactFlowProvider>
        )}
        <Legend hint={view === "3d" ? "tıkla: ayrıntı · sürükle: döndür · sağ tık: kaydır · tekerlek: yakınlaş" : "tıkla: ayrıntı"} />
        {info && <NodeInfoPanel info={info} runtime={runtime} onClose={() => setSelected(null)} />}
      </div>

      {showCode && (
        <pre className="max-h-72 overflow-auto border-t border-line bg-panel-2 p-4 font-mono text-[11px] leading-relaxed text-muted">{mermaid}</pre>
      )}
    </div>
  );
}

function Flow2D({
  graph,
  lay,
  mode,
  step,
  title,
  onSelect,
}: {
  graph: Graph;
  lay: Layout;
  mode: DiagramMode;
  step: number | null;
  title: string;
  onSelect: (id: string | null) => void;
}) {
  const orderOf = useMemo(() => new Map(graph.nodes.map((n) => [n.id, n.order])), [graph]);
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
          data: { kind: e.kind, label: e.label, mode, hot: step !== null && so < step && to === step, dim: step !== null && to > step },
          markerEnd: { type: MarkerType.ArrowClosed, color: edgeColor[e.kind], width: 16, height: 16 },
        };
      }),
    [graph, lay, orderOf, mode, step],
  );

  return (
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
      onNodeClick={(_, n) => n.type === "arch" && onSelect(n.id)}
      onPaneClick={() => onSelect(null)}
      style={{ background: "transparent" }}
    >
      <Background variant={BackgroundVariant.Dots} gap={20} size={1.6} color="#c9b8a0" />
      <Controls showInteractive={false} position="bottom-left" />
      <MiniMap
        pannable
        zoomable
        position="bottom-right"
        nodeColor={(n) => (n.type === "arch" ? kindStyle[(n as ArchFlowNode).data.node.kind].color : "transparent")}
        maskColor="rgba(245,239,228,0.7)"
      />
    </ReactFlow>
  );
}

function Toggle({ label, value, options, onChange }: { label: string; value: string; options: [string, string][]; onChange: (v: string) => void }) {
  return (
    <div className="flex rounded-lg bg-panel-2 p-0.5 ring-1 ring-line" role="radiogroup" aria-label={label}>
      {options.map(([v, l]) => (
        <button
          key={v}
          role="radio"
          aria-checked={value === v}
          onClick={() => onChange(v)}
          className={`rounded-md px-3 py-1 text-xs font-medium transition ${
            value === v ? "bg-panel text-accent-deep shadow-paper ring-1 ring-line" : "text-muted hover:text-text"
          }`}
        >
          {l}
        </button>
      ))}
    </div>
  );
}

function ToolbarButton({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} className="rounded-lg bg-panel px-2.5 py-1 text-xs text-muted ring-1 ring-line hover:text-text">
      {children}
    </button>
  );
}

function Legend({ hint }: { hint?: string }) {
  const items = [
    ["flow", "akış"],
    ["commit", "Git commit"],
    ["sync", "dağıtım / sync"],
    ["promote", "ortam terfisi"],
    ["monitor", "telemetri"],
  ] as const;
  return (
    <div className="pointer-events-none absolute right-3 top-3 flex max-w-[70%] flex-wrap justify-end gap-3 rounded-lg bg-panel/90 px-3 py-1.5 text-[10px] text-muted shadow-paper ring-1 ring-line">
      {items.map(([k, l]) => (
        <span key={k} className="flex items-center gap-1.5">
          <span className="h-[2px] w-4 rounded" style={{ background: edgeColor[k] }} />
          {l}
        </span>
      ))}
      <span className="flex items-center gap-1.5">
        <span className="rounded border border-dashed border-muted px-1 leading-none">öneri</span> önerilen araç
      </span>
      {hint && <span className="w-full text-right text-muted/80">{hint}</span>}
    </div>
  );
}
