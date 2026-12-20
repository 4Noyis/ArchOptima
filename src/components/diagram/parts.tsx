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
import { ToolLogo } from "@/components/ToolLogo";
import type { EdgeKind, GraphNode, NodeKind } from "@/lib/engine/types";
import { edgeKindColor, kindColor, palette } from "@/lib/theme";
import { NODE_WIDTH } from "./layout";

export type DiagramMode = "animated" | "static";
export type SimState = "idle" | "pending" | "active" | "done";

export type ArchNodeData = { node: GraphNode; mode: DiagramMode; sim: SimState };
export type ArchFlowNode = Node<ArchNodeData, "arch">;

export const kindStyle: Record<NodeKind, { color: string; icon: string; title: string }> = {
  source: { color: kindColor.source, icon: "</>", title: "Kaynak" },
  ci: { color: kindColor.ci, icon: "CI", title: "CI" },
  stage: { color: kindColor.stage, icon: "▸", title: "Aşama" },
  registry: { color: kindColor.registry, icon: "▦", title: "Depo" },
  repo: { color: kindColor.repo, icon: "⎇", title: "Git" },
  cd: { color: kindColor.cd, icon: "⟳", title: "Dağıtım" },
  gate: { color: kindColor.gate, icon: "◆", title: "Kapı" },
  env: { color: kindColor.env, icon: "◉", title: "Ortam" },
  operate: { color: kindColor.operate, icon: "◎", title: "İşletim" },
};

export const edgeColor: Record<EdgeKind, string> = edgeKindColor;

export const phaseLabel: Record<string, string> = {
  build: "derleme",
  verify: "doğrulama",
  secure: "güvenlik",
  package: "paket",
  release: "sürüm",
  deploy: "dağıtım",
  operate: "işletim",
  source: "kaynak",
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
  const isGate = node.kind === "gate" || node.gate;
  const isProdEnv = node.kind === "env" && node.sublabel?.includes("·");

  const ring =
    sim === "active"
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
        <span className="truncate text-[13px] font-semibold leading-tight text-text">{node.label}</span>
        {isGate && (
          <span className="ml-auto rounded bg-gate/15 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-gate">kapı</span>
        )}
        {sim === "done" && <span className="ml-auto text-xs text-env">✓</span>}
      </div>
      {node.sublabel && (
        <div className={`mt-0.5 truncate pl-8 text-[11px] ${isProdEnv ? "font-medium text-env" : "text-muted"}`}>{node.sublabel}</div>
      )}
      {!node.sublabel && node.phase && (
        <div className="mt-0.5 pl-8 text-[10px] uppercase tracking-wider text-muted/80">{phaseLabel[node.phase]}</div>
      )}
      {node.tools.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1">
          {node.tools.map((t) => (
            <span
              key={t.id}
              title={t.owned ? "Mevcut aracınız" : "ArchOptima önerisi (henüz kullanmıyorsunuz)"}
              className={`inline-flex max-w-full items-center gap-1 truncate rounded-md px-1.5 py-0.5 text-[11px] ${
                t.owned ? "bg-panel-2 text-text ring-1 ring-line" : "border border-dashed text-muted"
              }`}
              style={t.owned ? undefined : { borderColor: `${s.color}99` }}
            >
              <ToolLogo id={t.id} size={12} />
              {t.name}
              {!t.owned && <span className="ml-0.5 text-[9px] text-accent">öneri</span>}
            </span>
          ))}
        </div>
      )}
      <Handle id="r" type="source" position={Position.Right} className="!h-2 !w-2 !border-0 !bg-line" />
      <Handle id="b" type="source" position={Position.Bottom} style={{ left: "65%" }} className="!h-1 !w-1 !border-0 !bg-transparent" />
    </div>
  );
}

export type FlowEdgeData = { kind: EdgeKind; label?: string; mode: DiagramMode; hot: boolean; dim: boolean };
export type ArchFlowEdge = Edge<FlowEdgeData, "flow">;

export function FlowEdge({ id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, markerEnd, data }: EdgeProps<ArchFlowEdge>) {
  const [path, labelX, labelY] = getSmoothStepPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, borderRadius: 14 });
  const kind = data?.kind ?? "flow";
  const color = edgeColor[kind];
  const live = data?.mode === "animated";
  const dashed = kind === "sync" || kind === "monitor";
  const hot = !!data?.hot;
  const opacity = data?.dim ? 0.18 : hot ? 1 : live ? 0.45 : 0.8;
  const dur = kind === "sync" ? 3.2 : kind === "monitor" ? 2.6 : 1.8;
  const particles = kind === "flow" || kind === "promote" ? 2 : 1;

  return (
    <>
      <BaseEdge
        id={id}
        path={path}
        markerEnd={markerEnd}
        style={{ stroke: color, strokeWidth: hot ? 2.6 : 1.6, opacity, strokeDasharray: dashed ? "5 6" : undefined, transition: "opacity .4s" }}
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
