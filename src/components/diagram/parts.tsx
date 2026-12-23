"use client";

import {
  BaseEdge,
  EdgeLabelRenderer,
  getSmoothStepPath,
  Handle,
  Position,
  type Edge,
  type EdgeProps,
  type Node,
  type NodeProps,
} from "@xyflow/react";
import { createContext, useContext } from "react";
import { ToolLogo } from "@/components/ToolLogo";
import { useT } from "@/i18n/context";
import { m, mAll } from "@/i18n/core";
import type { EdgeKind, GraphNode, NodeKind } from "@/lib/engine/types";
import { edgeKindColor, kindColor, palette } from "@/lib/theme";
import { NODE_WIDTH } from "./layout";

export type DiagramMode = "animated" | "static";

/** 2D haritadaki kartların ortak seçimi okuması için (3D ile aynı kimlikler). */
export const SelectionContext = createContext<{
  selected: string | null;
  onSelect: (id: string | null) => void;
  /** Seçimle ilgili düğümler (seçili aracın bölgesi, seçili akışın uçları). */
  ctxNodes: Set<string>;
}>({ selected: null, onSelect: () => {}, ctxNodes: new Set() });
export type SimState = "idle" | "pending" | "active" | "done";

export type ArchNodeData = { node: GraphNode; mode: DiagramMode; sim: SimState };
export type ArchFlowNode = Node<ArchNodeData, "arch">;

export const kindStyle: Record<NodeKind, { color: string; icon: string; title: string }> = mAll({
  source: { color: kindColor.source, icon: "</>", title: "Kaynak" },
  ci: { color: kindColor.ci, icon: "CI", title: "CI" },
  stage: { color: kindColor.stage, icon: "▸", title: "Aşama" },
  registry: { color: kindColor.registry, icon: "▦", title: "Depo" },
  repo: { color: kindColor.repo, icon: "⎇", title: "Git" },
  cd: { color: kindColor.cd, icon: "⟳", title: "Dağıtım" },
  gate: { color: kindColor.gate, icon: "◆", title: "Kapı" },
  env: { color: kindColor.env, icon: "◉", title: "Ortam" },
  operate: { color: kindColor.operate, icon: "◎", title: "İşletim" },
});

export const edgeColor: Record<EdgeKind, string> = edgeKindColor;

export const phaseLabel: Record<string, string> = {
  build: m("derleme"),
  verify: m("doğrulama"),
  secure: m("güvenlik"),
  package: m("paket"),
  release: m("sürüm"),
  deploy: m("dağıtım"),
  operate: m("işletim"),
  source: m("kaynak"),
};

/** Düğümün kendisini temsil eden logo: araç varsa ilk araç, ortamsa çalışma ortamı. */
export const primaryLogoId = (n: GraphNode, runtime?: string) =>
  n.kind === "env" ? runtime : n.tools.find((t) => t.owned)?.id ?? n.tools[0]?.id;

export type LaneNodeData = { label: string; color: string; width: number; height: number };
export type LaneFlowNode = Node<LaneNodeData, "lane">;

export function LaneNode({ data }: NodeProps<LaneFlowNode>) {
  return (
    <div
      className="rounded-2xl"
      style={{
        width: data.width,
        height: data.height,
        background: `linear-gradient(90deg, ${data.color}14, ${palette.card}00 70%)`,
        border: `1px solid ${data.color}30`,
      }}
    >
      <div className="px-4 pt-2 font-mono text-[11px] uppercase tracking-[0.14em]" style={{ color: data.color }}>
        {data.label}
      </div>
    </div>
  );
}

export function ArchNode({ data }: NodeProps<ArchFlowNode>) {
  const { node, sim } = data;
  const s = kindStyle[node.kind];
  const t = useT();
  const sel = useContext(SelectionContext);
  const zid = `zone:${node.id}`;
  const isSel = sel.selected === zid;
  const inCtx = !isSel && sel.ctxNodes.has(node.id);
  const isGate = node.kind === "gate" || node.gate;
  const isProdEnv = node.kind === "env" && node.sublabel?.includes("·");

  const ring = isSel
    ? `0 0 0 3px ${palette.clay}, 0 10px 26px -8px ${palette.clay}99`
    : inCtx
      ? `0 0 0 2px ${palette.clay}88, 0 4px 12px -8px rgba(62,44,30,.3)`
      : sim === "active"
      ? `0 0 0 2px ${s.color}, 0 10px 24px -8px ${s.color}88`
      : sim === "done"
        ? `0 0 0 1px ${s.color}88, 0 4px 12px -8px rgba(62,44,30,.3)`
        : `0 0 0 1px ${palette.line}, 0 4px 12px -8px rgba(62,44,30,.25)`;

  return (
    <div
      className={`relative rounded-xl px-3 py-2.5 text-left transition-[opacity,box-shadow] duration-500 ${sim === "active" ? "ao-node-active" : ""}`}
      style={{
        width: NODE_WIDTH,
        opacity: sim === "pending" ? 0.4 : 1,
        boxShadow: ring,
        ["--glow" as string]: `${s.color}77`,
        background: node.kind === "env" ? `linear-gradient(135deg, ${s.color}22, ${palette.card} 60%)` : palette.card,
      }}
    >
      <Handle id="l" type="target" position={Position.Left} className="!h-2 !w-2 !border-0 !bg-line" />
      <Handle id="t" type="target" position={Position.Top} className="!h-1 !w-1 !border-0 !bg-transparent" />
      <Handle id="bt" type="target" position={Position.Bottom} style={{ left: "35%" }} className="!h-1 !w-1 !border-0 !bg-transparent" />
      <div className="absolute left-0 top-3 bottom-3 w-[3px] rounded-r" style={{ background: s.color }} />
      <div className="flex items-center gap-2">
        <span
          className="grid h-6 min-w-6 place-items-center rounded-md px-1 font-mono text-[10px] font-bold"
          style={{ color: s.color, background: `${s.color}18` }}
        >
          {s.icon}
        </span>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            sel.onSelect(isSel ? null : zid);
          }}
          aria-pressed={isSel}
          title={node.label}
          className="nodrag truncate rounded text-left text-[13px] font-semibold leading-tight text-text hover:text-accent-deep focus-visible:outline-2 focus-visible:outline-accent"
        >
          {node.label}
        </button>
        {isGate && (
          <span className="ml-auto rounded bg-gate/15 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-gate">{t("kapı")}</span>
        )}
        {sim === "done" && <span className="ml-auto text-xs text-env">✓</span>}
      </div>
      {node.sublabel && (
        <div className={`mt-0.5 truncate pl-8 text-[11px] ${isProdEnv ? "font-medium text-env" : "text-muted"}`}>{node.sublabel}</div>
      )}
      {!node.sublabel && node.phase && (
        <div className="mt-0.5 pl-8 text-[10px] uppercase tracking-wider text-muted/80">{t(phaseLabel[node.phase])}</div>
      )}
      {node.tools.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1">
          {node.tools.map((tool) => {
            const tid = `tool:${node.id}:${tool.id}`;
            const on = sel.selected === tid;
            return (
              <button
                type="button"
                key={tool.id}
                onClick={(e) => {
                  e.stopPropagation();
                  sel.onSelect(on ? null : tid);
                }}
                aria-pressed={on}
                title={`${tool.name} · ${tool.owned ? t("Beyan edilen: formda seçtiniz (doğrulanmadı)") : t("Önerilen: formda bu aşama için araç yok")}`}
                aria-label={`${tool.name} (${[tool.owned ? t("beyan edilen") : t("önerilen"), tool.assumed ? t("yapılandırıldığı varsayıldı") : ""].filter(Boolean).join(", ")})`}
                className={`nodrag inline-flex max-w-full items-center gap-1 truncate rounded-md px-1.5 py-0.5 text-[11px] focus-visible:outline-2 focus-visible:outline-accent ${
                  on
                    ? "bg-accent text-white"
                    : tool.owned
                      ? "bg-panel-2 text-text ring-1 ring-line hover:ring-accent/60"
                      : "border border-dashed text-muted hover:text-text"
                }`}
                style={tool.owned || on ? undefined : { borderColor: `${s.color}99` }}
              >
                <ToolLogo id={tool.id} size={12} />
                {tool.name}
                {!tool.owned && <span className={`ml-0.5 text-[9px] ${on ? "text-white/85" : "text-accent"}`}>{t("öneri")}</span>}
                {tool.assumed && <span className={on ? "text-white/85" : "text-accent-deep"}>?</span>}
              </button>
            );
          })}
        </div>
      )}
      <Handle id="r" type="source" position={Position.Right} className="!h-2 !w-2 !border-0 !bg-line" />
      <Handle id="b" type="source" position={Position.Bottom} style={{ left: "65%" }} className="!h-1 !w-1 !border-0 !bg-transparent" />
    </div>
  );
}

export type FlowEdgeData = { kind: EdgeKind; label?: string; mode: DiagramMode; hot: boolean; dim: boolean; selected?: boolean };
export type ArchFlowEdge = Edge<FlowEdgeData, "flow">;

export function FlowEdge({ id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, markerEnd, data }: EdgeProps<ArchFlowEdge>) {
  const [path, labelX, labelY] = getSmoothStepPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, borderRadius: 14 });
  const kind = data?.kind ?? "flow";
  const color = edgeColor[kind];
  const live = data?.mode === "animated";
  const dashed = kind === "sync" || kind === "monitor";
  const hot = !!data?.hot;
  const picked = !!data?.selected;
  const opacity = data?.dim ? 0.18 : hot || picked ? 1 : live ? 0.45 : 0.8;
  const dur = kind === "sync" ? 3.2 : kind === "monitor" ? 2.6 : 1.8;
  const particles = kind === "flow" || kind === "promote" ? 2 : 1;

  return (
    <>
      {picked && <path d={path} fill="none" stroke={palette.clay} strokeWidth={9} strokeOpacity={0.25} strokeLinecap="round" />}
      <BaseEdge
        id={id}
        path={path}
        markerEnd={markerEnd}
        interactionWidth={18}
        style={{ stroke: color, strokeWidth: picked ? 3 : hot ? 2.6 : 1.6, opacity, strokeDasharray: dashed ? "5 6" : undefined, transition: "opacity .4s" }}
      />
      {live && !data?.dim && (
        <>
          <path d={path} fill="none" stroke={color} strokeWidth={hot ? 3 : 1.6} className="ao-edge-flow" style={{ opacity: hot ? 0.9 : 0.5 }} />
          {Array.from({ length: particles }).map((_, i) => (
            <circle key={i} r={hot ? 4 : 3} fill={color}>
              <animateMotion dur={`${dur}s`} begin={`${(i * dur) / particles}s`} repeatCount="indefinite" path={path} />
            </circle>
          ))}
        </>
      )}
      {data?.label && (
        <EdgeLabelRenderer>
          <div
            className="nodrag nopan pointer-events-none absolute rounded px-1.5 py-0.5 font-mono text-[10px]"
            style={{
              transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
              background: palette.card,
              color,
              border: `1px solid ${color}55`,
              opacity: data.dim ? 0.3 : 1,
            }}
          >
            {data.label}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
}
