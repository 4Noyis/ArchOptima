"use client";

import "@xyflow/react/dist/style.css";
import { Background, BackgroundVariant, MarkerType, MiniMap, ReactFlow, ReactFlowProvider, useReactFlow } from "@xyflow/react";
import dynamic from "next/dynamic";
import { useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { CamMode } from "../diagram3d/Topology3D";
import { focusNodes, type PipelineScene } from "@/lib/engine/scene";
import { toMermaid } from "@/lib/engine/mermaid";
import { useT } from "@/i18n/context";
import type { Graph, Recommendation } from "@/lib/engine/types";
import { layout, type Layout } from "./layout";
import type { ViewApi, ViewApiRef } from "./viewApi";
import {
  ArchNode,
  edgeColor,
  FlowEdge,
  kindStyle,
  LaneNode,
  SelectionContext,
  type ArchFlowEdge,
  type ArchFlowNode,
  type DiagramMode,
  type LaneFlowNode,
  type SimState,
} from "./parts";

const Topology3D = dynamic(() => import("../diagram3d/Topology3D"), {
  ssr: false,
  loading: () => <Loading3D />,
});

function Loading3D() {
  const t = useT();
  return <div className="grid h-full place-items-center text-sm text-muted">{t("3D sahne hazırlanıyor…")}</div>;
}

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

const narrowQuery = "(max-width: 639px)";
const subscribeNarrow = (cb: () => void) => {
  const m = window.matchMedia(narrowQuery);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
};
/** Dar ekran: 3D sahne varsayılan olarak sade çizilir (daha az geometri, daha az kalabalık). */
const useNarrow = () => useSyncExternalStore(subscribeNarrow, () => window.matchMedia(narrowQuery).matches, () => false);

export type View = "3d" | "2d";
/** 2D kartlarının okunabildiği en küçük ölçek (13 px kart başlığı ≈ 10 px). */
const READABLE = 0.75;
type Props = {
  rec: Recommendation;
  scene: PipelineScene;
  /** Ortak seçim (zone:… / tool:… / flow:…). 2D ve 3D aynı değeri okur. */
  selected: string | null;
  onSelect: (id: string | null) => void;
};

/**
 * Hat tuvali: aynı hat modelini 2D harita ya da 3D sahne olarak gösterir.
 * Görünüm ve kamera modu bileşen içinde kalır (öneri değişince korunur);
 * seçim üst bileşendedir, böylece 2D ↔ 3D geçişinde ve sol panelde aynıdır.
 */
export function ArchitectureDiagram({ rec, scene, selected, onSelect }: Props) {
  const t = useT();
  const { graph } = rec;
  const title = rec.pattern.name;
  const runtime = rec.delivery.runtime;
  const reducedMotion = useReducedMotion();
  const [chosenView, setView] = useState<View | null>(null);
  const [chosenMode, setMode] = useState<DiagramMode | null>(null);
  const [camMode, setCamMode] = useState<CamMode>("orbit");
  const narrow = useNarrow();
  const [chosenDetail, setDetail] = useState<"factory" | "simple" | null>(null);
  const detail = chosenDetail ?? (narrow ? "simple" : "factory");
  const view: View = chosenView ?? (reducedMotion ? "2d" : "3d");
  const mode: DiagramMode = chosenMode ?? (reducedMotion ? "static" : "animated");
  const [step, setStep] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [showCode, setShowCode] = useState(false);
  const [copied, setCopied] = useState(false);
  const [camKey, setCamKey] = useState(0);
  const api = useRef<ViewApi | null>(null);

  const lay = useMemo(() => layout(graph), [graph]);
  const maxOrder = useMemo(() => Math.max(...graph.nodes.map((n) => n.order)), [graph]);
  const mermaid = useMemo(() => toMermaid(graph, title, t), [graph, title, t]);
  const ctxNodes = useMemo(() => new Set(focusNodes(scene, selected)), [scene, selected]);
  const selCtx = useMemo(() => ({ selected, onSelect, ctxNodes }), [selected, onSelect, ctxNodes]);

  // Akış simülasyonu: düğümler sırasıyla "çalışır"; onay kapılarında biraz beklenir.
  useEffect(() => {
    if (!playing) return;
    const current = step ?? -1;
    if (current > maxOrder) {
      const timer = setTimeout(() => setPlaying(false), 0);
      return () => clearTimeout(timer);
    }
    const atGate = graph.nodes.some((n) => n.order === current && (n.kind === "gate" || n.gate));
    const timer = setTimeout(() => setStep(current + 1), current < 0 ? 50 : atGate ? 1300 : 650);
    return () => clearTimeout(timer);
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
  const exitWalk = useCallback(() => setCamMode("orbit"), []);

  const done = step !== null && step > maxOrder;

  return (
    <div
      className="notebook relative h-full min-h-[460px] w-full overflow-hidden"
      // Orta tuş: tarayıcının otomatik kaydırması yerine tuvalde gezinme.
      onMouseDown={(e) => {
        if (e.button === 1) e.preventDefault();
      }}
    >
      {view === "3d" ? (
        <Topology3D
          key={`${title}-${camKey}`}
          graph={graph}
          lay={lay}
          scene={scene}
          step={step}
          animated={mode === "animated"}
          runtime={runtime}
          selected={selected}
          onSelect={onSelect}
          camMode={camMode}
          onExitWalk={exitWalk}
          apiRef={api}
          deco={detail === "factory"}
        />
      ) : (
        <SelectionContext.Provider value={selCtx}>
          <ReactFlowProvider>
            <Flow2D graph={graph} lay={lay} mode={mode} step={step} title={title} scene={scene} apiRef={api} />
          </ReactFlowProvider>
        </SelectionContext.Provider>
      )}

      {/* Sol üst: öneri adı ve yakınlaştırma */}
      <div className="pointer-events-none absolute left-3 top-3 z-10 flex flex-col items-start gap-2">
        <div className="pointer-events-auto hidden max-w-[min(420px,40vw)] truncate rounded-lg bg-panel/95 px-2.5 py-1 text-xs shadow-paper ring-1 ring-line xl:block">
          <span className="text-muted">{t("Hat")} · </span>
          <b className="font-semibold">{title}</b>
          <span className="ml-1.5 font-mono text-muted">{rec.score}/100</span>
        </div>
        <div className="pointer-events-auto flex flex-col overflow-hidden rounded-lg bg-panel/95 shadow-paper ring-1 ring-line" role="group" aria-label={t("Yakınlaştırma")}>
          <ZoomButton label={camMode === "walk" && view === "3d" ? t("İleri") : t("Yakınlaştır")} onClick={() => api.current?.zoomIn()}>
            +
          </ZoomButton>
          <ZoomButton label={camMode === "walk" && view === "3d" ? t("Geri") : t("Uzaklaştır")} onClick={() => api.current?.zoomOut()}>
            −
          </ZoomButton>
          <ZoomButton label={camMode === "walk" && view === "3d" ? t("Başlangıç noktasına dön") : t("Tüm hattı sığdır")} onClick={() => api.current?.fit()}>
            ⤢
          </ZoomButton>
        </div>
      </div>

      {/* Sağ üst: görünüm denetimleri */}
      <div className="absolute right-3 top-3 z-10 flex max-w-[calc(100%-4rem)] flex-col items-end gap-2">
        <div className="flex flex-wrap justify-end gap-2">
          <Toggle
            label={t("Boyut")}
            value={view}
            options={[
              ["2d", t("2D harita")],
              ["3d", t("3D sahne")],
            ]}
            onChange={(v) => setView(v as View)}
          />
          {view === "3d" && (
            <Toggle
              label={t("Kamera")}
              value={camMode}
              options={[
                ["orbit", t("Yukarıdan")],
                ["walk", t("Göz hizası")],
              ]}
              onChange={(v) => setCamMode(v as CamMode)}
            />
          )}
          {view === "3d" && (
            <Toggle
              label={t("Ayrıntı")}
              value={detail}
              options={[
                ["factory", t("Fabrika")],
                ["simple", t("Sade")],
              ]}
              onChange={(v) => setDetail(v as "factory" | "simple")}
            />
          )}
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Toggle
            label={t("Hareket")}
            value={mode}
            options={[
              ["animated", t("Canlı")],
              ["static", t("Düz")],
            ]}
            onChange={(v) => {
              setMode(v as DiagramMode);
              if (v === "static") reset();
            }}
          />
          <button
            onClick={playing ? () => setPlaying(false) : play}
            className="rounded-lg bg-accent-deep px-3 py-1 text-xs font-semibold text-white shadow-paper hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            {playing ? t("❚❚ Duraklat") : done ? t("↻ Tekrar oynat") : t("▶ Akışı oynat")}
          </button>
          {step !== null && (
            <>
              <ToolbarButton onClick={reset}>{t("Sıfırla")}</ToolbarButton>
              <span className="rounded bg-panel/95 px-1.5 font-mono text-[11px] text-muted" aria-live="polite">
                {t("adım {n}/{total}", { n: Math.min(step + 1, maxOrder + 1), total: maxOrder + 1 })}
              </span>
            </>
          )}
          <details className="relative">
            <summary className="cursor-pointer list-none rounded-lg bg-panel px-2.5 py-1 text-xs text-muted ring-1 ring-line hover:text-text">
              {t("Dışa aktar ▾")}
            </summary>
            <div className="absolute right-0 top-8 z-20 flex w-44 flex-col gap-1 rounded-lg bg-panel p-1.5 shadow-paper ring-1 ring-line">
              {view === "3d" && <ToolbarButton onClick={() => setCamKey((k) => k + 1)}>{t("Kamerayı sıfırla")}</ToolbarButton>}
              <ToolbarButton onClick={() => setShowCode((v) => !v)}>{showCode ? t("Mermaid kodunu gizle") : t("Mermaid kodu")}</ToolbarButton>
              <ToolbarButton onClick={copy}>{copied ? t("Kopyalandı ✓") : t("Mermaid kopyala")}</ToolbarButton>
              <ToolbarButton onClick={download}>{t(".mmd indir")}</ToolbarButton>
            </div>
          </details>
        </div>
      </div>

      <div className="pointer-events-none absolute bottom-3 left-3 right-3 z-10 flex flex-col items-start gap-1 text-[10.5px] text-muted">
        {view === "2d" && (
          <p className="hidden max-w-full rounded bg-panel/90 px-2 py-1 ring-1 ring-line sm:block">
            {t("sürükle veya orta tuş basılı: kaydır · tekerlek / + −: yakınlaş · karta, araca veya bağlantıya tıkla: ayrıntı · Esc: seçimi kaldır")}
          </p>
        )}
        {view === "3d" && camMode === "orbit" && (
          <p className="hidden max-w-full rounded bg-panel/90 px-2 py-1 ring-1 ring-line sm:block">
            {t("sürükle: döndür · orta tuş basılı / sağ tık: gezin · tekerlek: yakınlaş · istasyon, makine veya konveyör: ayrıntı · Tab / oklar: istasyonlar arasında gez")}
          </p>
        )}
        {!(view === "3d" && camMode === "walk") && (
          <p className="max-w-full rounded bg-panel/90 px-2 py-0.5 text-[10px] ring-1 ring-line">
            {t("Öneri görselleştirmesi: çalışan, kurulmuş veya doğrulanmış bir hat değildir.")}
          </p>
        )}
      </div>

      {showCode && (
        <pre className="absolute inset-x-3 bottom-3 z-20 max-h-60 overflow-auto rounded-lg bg-panel-2 p-4 font-mono text-[11px] leading-relaxed text-muted shadow-paper ring-1 ring-line">
          {mermaid}
        </pre>
      )}
    </div>
  );
}

function ZoomButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="grid h-8 w-8 place-items-center border-b border-line text-base text-text last:border-b-0 hover:bg-panel-2 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
    >
      {children}
    </button>
  );
}

function Flow2D({
  graph,
  lay,
  mode,
  step,
  title,
  scene,
  apiRef,
}: {
  graph: Graph;
  lay: Layout;
  mode: DiagramMode;
  step: number | null;
  title: string;
  scene: PipelineScene;
  apiRef: ViewApiRef;
}) {
  const { selected, onSelect } = useContext(SelectionContext);
  const t = useT();
  const rf = useReactFlow();
  const orderOf = useMemo(() => new Map(graph.nodes.map((n) => [n.id, n.order])), [graph]);
  const simOf = (order: number): SimState =>
    step === null ? "idle" : order < step ? "done" : order === step ? "active" : "pending";

  /**
   * Tüm hattı sığdırır; dar alanda kartlar okunamayacak kadar küçülecekse (< READABLE)
   * okunur ölçekte hattın başından (ilk şeridin sol üstü) başlar. Kaydırma ile gezilir.
   */
  const fitReadable = useCallback(
    (duration = 0) => {
      const host = document.querySelector<HTMLElement>(".react-flow")?.getBoundingClientRect();
      const first = lay.lanes[0];
      if (!host || !first) return void rf.fitView({ padding: 0.06, duration });
      const minX = Math.min(...lay.lanes.map((l) => l.x));
      const minY = Math.min(...lay.lanes.map((l) => l.y));
      const maxX = Math.max(...lay.lanes.map((l) => l.x + l.width));
      const maxY = Math.max(...lay.lanes.map((l) => l.y + l.height));
      const fitZoom = Math.min(host.width / ((maxX - minX) * 1.06), host.height / ((maxY - minY) * 1.06));
      if (fitZoom >= READABLE) return void rf.fitView({ padding: 0.06, duration });
      // Üstteki araç çubukları için boşluk bırak.
      const top = host.width < 640 ? 150 : 90;
      rf.setViewport({ x: 12 - minX * READABLE, y: top - minY * READABLE, zoom: READABLE }, { duration });
    },
    [lay, rf],
  );

  useEffect(() => {
    apiRef.current = {
      zoomIn: () => rf.zoomIn({ duration: 200 }),
      zoomOut: () => rf.zoomOut({ duration: 200 }),
      fit: () => fitReadable(300),
    };
    return () => {
      apiRef.current = null;
    };
  }, [apiRef, rf, fitReadable]);

  // Seçim değişince (ya da 3D'den gelince) seçili öğeyi ortala; bağlam kaybolmaz.
  const focus = focusNodes(scene, selected).join("|");
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!ready || !focus) return;
    const ids = focus.split("|").map((id) => ({ id }));
    const timer = setTimeout(() => rf.fitView({ nodes: ids, padding: 0.9, minZoom: READABLE, maxZoom: 1.05, duration: 350 }), 30);
    return () => clearTimeout(timer);
  }, [focus, ready, rf]);

  const nodes: (ArchFlowNode | LaneFlowNode)[] = useMemo(
    () => [
      ...lay.lanes.map(
        (l): LaneFlowNode => ({
          id: `lane-${l.id}`,
          type: "lane",
          position: { x: l.x, y: l.y },
          data: { label: t(l.label), color: l.color, width: l.width, height: l.height },
          draggable: false,
          selectable: false,
          focusable: false,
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
          focusable: false,
        }),
      ),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [graph, lay, mode, step, t],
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
          focusable: false,
          data: {
            kind: e.kind,
            label: e.label,
            mode,
            hot: step !== null && so < step && to === step,
            dim: step !== null && to > step,
            selected: selected === `flow:${e.id}`,
          },
          markerEnd: { type: MarkerType.ArrowClosed, color: edgeColor[e.kind], width: 16, height: 16 },
        };
      }),
    [graph, lay, orderOf, mode, step, selected],
  );

  return (
    <div
      className="h-full w-full"
      onKeyDown={(e) => {
        if (e.key === "Escape") onSelect(null);
      }}
    >
      <ReactFlow
        key={title}
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onInit={() => {
          fitReadable();
          setReady(true);
        }}
        minZoom={0.15}
        maxZoom={2}
        panOnDrag={[0, 1]}
        nodesConnectable={false}
        elementsSelectable={false}
        nodesFocusable={false}
        edgesFocusable={false}
        onNodeClick={(_, n) => n.type === "arch" && onSelect(selected === `zone:${n.id}` ? null : `zone:${n.id}`)}
        onEdgeClick={(_, e) => onSelect(selected === `flow:${e.id}` ? null : `flow:${e.id}`)}
        onPaneClick={() => onSelect(null)}
        style={{ background: "transparent" }}
        aria-label={t("2D hat haritası")}
      >
        <Background variant={BackgroundVariant.Dots} gap={20} size={1.6} color="#c9b8a0" />
        <MiniMap
          className="max-sm:!hidden"
          pannable
          zoomable
          position="bottom-right"
          ariaLabel={t("Mini harita")}
          nodeColor={(n) => (n.type === "arch" ? kindStyle[(n as ArchFlowNode).data.node.kind].color : "transparent")}
          nodeStrokeColor={(n) => (focus.split("|").includes(n.id) ? "#9c4a2d" : "transparent")}
          nodeStrokeWidth={6}
          maskColor="rgba(245,239,228,0.7)"
        />
      </ReactFlow>
    </div>
  );
}

function Toggle({ label, value, options, onChange }: { label: string; value: string; options: [string, string][]; onChange: (v: string) => void }) {
  return (
    <div className="flex rounded-lg bg-panel-2/95 p-0.5 shadow-paper ring-1 ring-line" role="radiogroup" aria-label={label}>
      {options.map(([v, l]) => (
        <button
          key={v}
          role="radio"
          aria-checked={value === v}
          onClick={() => onChange(v)}
          className={`rounded-md px-3 py-1 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-accent ${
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
    <button
      onClick={onClick}
      className="rounded-lg bg-panel px-2.5 py-1 text-left text-xs text-muted ring-1 ring-line hover:text-text focus-visible:outline-2 focus-visible:outline-accent"
    >
      {children}
    </button>
  );
}
