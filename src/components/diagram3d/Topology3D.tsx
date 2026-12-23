"use client";

import { ContactShadows, Edges, OrbitControls, OrthographicCamera, PerspectiveCamera } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { useT } from "@/i18n/context";
import { focusNodes, type PipelineScene, type SceneTool } from "@/lib/engine/scene";
import type { Graph, GraphNode } from "@/lib/engine/types";
import { palette } from "@/lib/theme";
import { kindStyle } from "../diagram/parts";
import { Conveyor, FLOOR_Y, Station } from "./factory";
import type { Layout } from "../diagram/layout";
import type { SimState } from "../diagram/parts";
import type { ViewApiRef } from "../diagram/viewApi";
import { toolTexture, topTexture } from "./textures";

/* İzometrik mimari çizim: ızgara aralıkları (sahne birimi) */
const PX = 2.5;
const PZ = 2.5;
const LANE_GAP = 1.1;
/** Kamera açısı: azimut +z'den +x'e, yükseklik yerden. */
const AZIMUTH = THREE.MathUtils.degToRad(34);
const ELEVATION = THREE.MathUtils.degToRad(33);

/** Göz hizası: zeminden göz yüksekliği (küpler 0.45–1.25 birim). */
const EYE = 1.05;

export type CamMode = "orbit" | "walk";

export type Topology3DProps = {
  graph: Graph;
  lay: Layout;
  scene: PipelineScene;
  step: number | null;
  animated: boolean;
  runtime?: string;
  /** Ortak seçim kimliği (zone:… / tool:… / flow:…); 2D ile aynı. */
  selected: string | null;
  onSelect: (id: string | null) => void;
  camMode: CamMode;
  onExitWalk: () => void;
  apiRef: ViewApiRef;
  /** Fabrika ayrıntıları (raylar, paneller, portal şeritleri). Kapalıyken sade geri dönüş. */
  deco: boolean;
};

type Shape = { kind: "box" | "cylinder"; f: number; h: number };
export type Pos = { node: GraphNode; x: number; z: number; shape: Shape };
export type Placed = Pos & { tex: THREE.CanvasTexture; tools: (SceneTool & { tex: THREE.CanvasTexture })[] };
/** Etiket katmanı: dünya konumu → ekran konumu, her karede kameradan yansıtılır. */
type Anchors = Map<string, { world: THREE.Vector3; el: HTMLElement | null; prio: number }>;
type LaneRect = { lane: Layout["lanes"][number]; x0: number; x1: number; z0: number; z1: number };

const mix = (a: string, b: string, t: number) => `#${new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString()}`;

function shapeOf(n: GraphNode, isProd: boolean): Shape {
  switch (n.kind) {
    case "registry":
    case "repo":
      return { kind: "cylinder", f: 1.1, h: 0.85 };
    case "env":
      return isProd ? { kind: "box", f: 1.5, h: 1.25 } : { kind: "box", f: 1.3, h: 1.0 };
    case "cd":
      return { kind: "box", f: 1.15, h: 1.0 };
    case "ci":
      return { kind: "box", f: 1.1, h: 0.9 };
    case "gate":
      return { kind: "box", f: 0.95, h: 0.45 };
    default:
      return { kind: "box", f: 1.0, h: 0.7 };
  }
}

export default function Topology3D(props: Topology3DProps) {
  // Canvas içine React bağlamı güvenilir geçmez: metinler burada, dışarıda çevrilir.
  const t = useT();
  // Kanvas dokuları web fontları yüklendikten sonra çizilir.
  const [fontsReady, setFontsReady] = useState(false);
  useEffect(() => {
    let alive = true;
    document.fonts.ready.then(() => alive && setFontsReady(true));
    return () => {
      alive = false;
    };
  }, []);

  const { graph, lay, scene, step, selected, onSelect, camMode, onExitWalk } = props;
  const wrap = useRef<HTMLDivElement>(null);
  const extent = useMemo(() => {
    const rows = Math.max(...lay.lanes.map((l) => l.rowStart + l.rowCount));
    const lanes = lay.lanes.length;
    const w = (lay.cols - 1) * PX;
    const d = (rows - 1) * PZ + (lanes - 1) * LANE_GAP;
    return { cx: w / 2, cz: d / 2, w: w + PX, d: d + PZ };
  }, [lay]);

  const positions = useMemo(() => {
    const envs = graph.nodes.filter((n) => n.kind === "env");
    const prodId = envs[envs.length - 1]?.id;
    const m = new Map<string, Pos>();
    for (const n of graph.nodes) {
      const c = lay.cells.get(n.id) ?? { col: 0, row: 0, laneIndex: 0 };
      m.set(n.id, {
        node: n,
        shape: shapeOf(n, n.id === prodId),
        x: c.col * PX - extent.cx,
        z: c.row * PZ + c.laneIndex * LANE_GAP - extent.cz,
      });
    }
    return m;
  }, [graph, lay, extent]);

  const laneRects = useMemo<LaneRect[]>(
    () =>
      lay.lanes.map((l) => {
        const cols = [...lay.cells.values()].filter((c) => c.laneIndex === l.laneIndex).map((c) => c.col);
        return laneRect(l, Math.min(...cols), Math.max(...cols), extent.cx, extent.cz);
      }),
    [lay, extent],
  );

  // Etiket bağlantı noktaları: istasyonun kameraya bakan alt kenarı; şerit adı şeridin ön-sol köşesi.
  // prio: çakışmada hangisinin görünür kalacağı (seçili > bağlam/odak > normal > şerit adı).
  const anchors = useMemo<Anchors>(() => {
    const m: Anchors = new Map();
    positions.forEach((p, id) => {
      const r = p.shape.f * 0.66;
      m.set(
        id,
        camMode === "walk"
          ? { world: new THREE.Vector3(p.x, p.shape.h + 0.62, p.z), el: null, prio: 1 }
          : { world: new THREE.Vector3(p.x + Math.sin(AZIMUTH) * r, 0, p.z + Math.cos(AZIMUTH) * r), el: null, prio: 1 },
      );
    });
    laneRects.forEach((b) => m.set(`lane:${b.lane.id}`, { world: new THREE.Vector3(b.x0 + 0.1, 0, b.z1 - 0.05), el: null, prio: 0 }));
    m.set("tool-tip", { world: new THREE.Vector3(), el: null, prio: 9 });
    return m;
  }, [positions, laneRects, camMode]);
  const [hoverTool, setHoverTool] = useState<{ id: string; world: THREE.Vector3 } | null>(null);
  const selTool = selected?.startsWith("tool:") ? scene.tools.find((t) => t.id === selected) : undefined;
  // Seçili aracın adı istasyon etiketinin altındaki makine düğmesinde zaten yazılı; ipucu yalnız üzerine gelince.
  const tipToolId = hoverTool?.id;
  const tipTool = tipToolId ? scene.tools.find((t) => t.id === tipToolId) : undefined;
  const toolWorld = useMemo(() => new Map<string, THREE.Vector3>(), []);
  // İpucunun konumu her karede makinenin güncel konumundan okunur (makine sahne çizilince kaydolur).
  const tipRef = useRef<string | null>(null);
  useEffect(() => {
    tipRef.current = tipToolId ?? null;
  }, [tipToolId]);
  const ctxNodes = useMemo(() => new Set(focusNodes(scene, selected)), [scene, selected]);

  // Klavye: odaktaki istasyon etiketi. Kamera ona döner; seçim değişince seçime döner.
  const [kbdZone, setKbdZone] = useState<string | null>(null);
  const [prevSel, setPrevSel] = useState(selected);
  if (prevSel !== selected) {
    setPrevSel(selected);
    setKbdZone(null);
  }
  const camFocus = useMemo(() => (kbdZone ? [kbdZone] : focusNodes(scene, selected)), [kbdZone, scene, selected]);

  // Araç düğmelerinin gösterileceği istasyon: seçili bölge, seçili aracın bölgesi veya klavye odağı.
  const selZone = selected?.startsWith("zone:") ? selected.slice(5) : selTool?.zoneId.slice(5);
  const toolsZone = kbdZone ?? selZone ?? null;

  const order = useMemo(() => [...positions.values()].sort((x, y) => x.node.order - y.node.order).map((p) => p.node.id), [positions]);
  const overlay = useRef<HTMLDivElement>(null);
  const focusZoneButton = (id: string) => overlay.current?.querySelector<HTMLButtonElement>(`[data-zone="${CSS.escape(id)}"]`)?.focus();

  // Anchor'lar her karede yansıtılır; çakışma önceliği seçimden gelir.
  useEffect(() => {
    anchors.forEach((a, id) => {
      if (id === "tool-tip" || id.startsWith("lane:")) return;
      a.prio = selected === `zone:${id}` || selZone === id ? 4 : kbdZone === id ? 3 : ctxNodes.has(id) ? 2 : 1;
    });
  }, [anchors, selected, selZone, kbdZone, ctxNodes]);

  const bind = (id: string) => (el: HTMLElement | null) => {
    const a = anchors.get(id);
    if (a) a.el = el;
  };
  const simOf = (order: number): SimState => (step === null ? "idle" : order < step ? "done" : order === step ? "active" : "pending");
  const statusText = (st: SceneTool["status"]) => (st === "declared" ? t("beyan edilen") : t("önerilen"));

  return (
    <div
      ref={wrap}
      className="relative h-full w-full outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
      tabIndex={0}
      role="application"
      aria-roledescription={t("3D hat sahnesi")}
      aria-label={
        camMode === "walk"
          ? t("Göz hizası: W/S veya yukarı/aşağı ok ileri-geri, A/D yana, Q/E veya sol/sağ ok dön, sürükleyerek bak, orta tuş basılı sürükleyerek yürü, Esc ile yukarıdan görünüme dön. Tab ile istasyon etiketlerine geçebilirsiniz.")
          : t("Yukarıdan görünüm: sürükleyerek döndür, orta tuş basılı sürükleyerek gezin, tekerlekle yakınlaş, öğeye tıklayarak seç. Tab veya ok tuşları istasyon etiketlerine geçer; Esc seçimi kaldırır.")
      }
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return;
        if (e.key === "Escape" && camMode !== "walk") onSelect(null);
        if (camMode === "orbit" && ["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp"].includes(e.key)) {
          e.preventDefault();
          const cur = selZone ?? order[0];
          if (cur) focusZoneButton(cur);
        }
      }}
    >
    <Canvas
      flat
      dpr={[1, 2]}
      gl={{ antialias: true, alpha: true }}
      onPointerMissed={(e) => e.type === "click" && camMode === "orbit" && onSelect(null)}
      fallback={<div className="grid h-full place-items-center text-sm text-muted">{t("Tarayıcınız WebGL desteklemiyor; 2D görünümü kullanın.")}</div>}
    >
      <ambientLight intensity={0.95} color="#fff6ea" />
      <directionalLight position={[4, 10, 7]} intensity={1.15} color="#fff1df" />
      <directionalLight position={[-6, 4, -3]} intensity={0.25} color="#f2d7c2" />

      {fontsReady && (
        <Scene
          {...props}
          positions={positions}
          laneRects={laneRects}
          ctxNodes={ctxNodes}
          kbdZone={kbdZone}
          onToolHover={(id, world) => setHoverTool(id && world ? { id, world } : null)}
          toolWorld={toolWorld}
        />
      )}
      <Projector anchors={anchors} walk={camMode === "walk"} tip={() => (tipRef.current ? toolWorld.get(tipRef.current) : undefined)} />

      <ContactShadows position={[0, -0.01, 0]} scale={[extent.w + 4, extent.d + 4]} opacity={0.28} blur={2.2} far={1.6} color="#5d3f2a" />
      {camMode === "orbit" ? (
        <>
          <OrthographicCamera makeDefault position={[30, 30, 30]} zoom={40} near={0.1} far={1000} />
          <CameraRig w={extent.w} d={extent.d} />
          {/* Sol: döndür · orta (basılı tut): kaydırarak gezin · sağ: kaydır · tekerlek: yakınlaştır */}
          <OrbitControls
            makeDefault
            enableDamping
            dampingFactor={0.1}
            maxPolarAngle={1.35}
            target={[0, 0, 0]}
            mouseButtons={{ LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.PAN }}
            screenSpacePanning={false}
          />
          <OrbitFocus positions={positions} focus={camFocus} apiRef={props.apiRef} w={extent.w} d={extent.d} />
        </>
      ) : (
        <>
          <PerspectiveCamera makeDefault fov={62} near={0.05} far={200} />
          <WalkControls
            el={wrap}
            positions={positions}
            focus={camFocus}
            bounds={{ w: extent.w + 6, d: extent.d + 6 }}
            onExit={onExitWalk}
            apiRef={props.apiRef}
          />
        </>
      )}
    </Canvas>

    {fontsReady && (
      <div
        ref={overlay}
        role="group"
        aria-label={t("3D sahnedeki istasyonlar ve makineler")}
        className="pointer-events-none absolute inset-0 overflow-hidden"
        onScroll={(e) => {
          // Odaklanan etiket kadraj dışındaysa tarayıcı bu katmanı kaydırabilir; konumlar kameradan gelir.
          e.currentTarget.scrollTop = 0;
          e.currentTarget.scrollLeft = 0;
        }}
      >
        {laneRects.map(({ lane }) => (
          <div
            key={lane.id}
            ref={bind(`lane:${lane.id}`)}
            data-hide="1"
            aria-hidden
            className="ao-3dlabel absolute left-0 top-0 whitespace-nowrap font-mono text-[10px] font-semibold uppercase tracking-[0.14em]"
            style={{ color: lane.color }}
          >
            <span className="-ml-2 inline-block -translate-x-full -translate-y-1/2 rounded bg-panel/90 px-1.5 py-0.5 ring-1 ring-line">{t(lane.label)}</span>
          </div>
        ))}
        {order.map((id) => {
          const { node } = positions.get(id)!;
          const sim = simOf(node.order);
          const isSel = selected === `zone:${node.id}`;
          const inCtx = !isSel && ctxNodes.has(node.id);
          const zone = scene.zones.find((z) => z.nodeId === node.id);
          const tools = zone?.tools ?? [];
          const showTools = toolsZone === node.id && tools.length > 0;
          const idx = order.indexOf(id);
          return (
            <div key={node.id} ref={bind(node.id)} data-hide="1" className="ao-3dlabel absolute left-0 top-0">
              <div className="flex -translate-x-1/2 translate-y-1 flex-col items-center gap-0.5">
                <button
                  data-zone={node.id}
                  onClick={() => onSelect(isSel ? null : `zone:${node.id}`)}
                  onFocus={(e) => {
                    if (e.currentTarget.matches(":focus-visible")) setKbdZone(node.id);
                  }}
                  onKeyDown={(e) => {
                    const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
                    if (step) {
                      e.preventDefault();
                      e.stopPropagation();
                      const next = order[(idx + step + order.length) % order.length];
                      setKbdZone(next);
                      focusZoneButton(next);
                    } else if (e.key === "Home" || e.key === "End") {
                      e.preventDefault();
                      const next = e.key === "Home" ? order[0] : order[order.length - 1];
                      setKbdZone(next);
                      focusZoneButton(next);
                    } else if (e.key === "Escape") {
                      e.stopPropagation();
                      setKbdZone(null);
                      if (camMode === "walk") onExitWalk();
                      else if (selected) onSelect(null);
                      else wrap.current?.focus();
                    }
                  }}
                  aria-pressed={isSel}
                  aria-label={[
                    `${node.label} — ${t(kindStyle[node.kind].title)}`,
                    tools.length ? t("{n} makine", { n: tools.length }) : "",
                    node.kind === "gate" || node.gate ? t("kapı") : "",
                  ]
                    .filter(Boolean)
                    .join(", ")}
                  className={`pointer-events-auto flex items-center gap-1 whitespace-nowrap rounded px-1.5 py-px text-[11px] font-semibold leading-tight transition-opacity focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                    isSel
                      ? "bg-accent-deep text-white shadow-paper"
                      : inCtx
                        ? "bg-panel text-accent-deep ring-2 ring-accent/60"
                        : "bg-panel/95 text-text ring-1 ring-line hover:ring-accent/70"
                  }`}
                  style={{ opacity: sim === "pending" ? 0.45 : 1 }}
                >
                  {sim === "done" && <span className="text-env">✓</span>}
                  {sim === "active" && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent" />}
                  {node.label}
                  {(node.kind === "gate" || node.gate) && <span className={isSel ? "text-white/80" : "text-gate"}>◆</span>}
                </button>
                {showTools && (
                  <ul className="pointer-events-auto flex flex-wrap justify-center gap-0.5" aria-label={t("{name} makineleri", { name: node.label })}>
                    {tools.map((tool) => {
                      const on = selected === tool.id;
                      return (
                        <li key={tool.id}>
                          <button
                            onClick={() => onSelect(on ? null : tool.id)}
                            onFocus={(e) => {
                              if (e.currentTarget.matches(":focus-visible")) setKbdZone(node.id);
                            }}
                            aria-pressed={on}
                            aria-label={`${tool.name} (${statusText(tool.status)})`}
                            className={`whitespace-nowrap rounded px-1 text-[10px] font-medium leading-4 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ink ${
                              on
                                ? "bg-text text-ink"
                                : tool.status === "declared"
                                  ? "bg-panel text-text ring-1 ring-text/40"
                                  : "bg-panel text-accent-deep ring-1 ring-dashed ring-accent/60"
                            }`}
                          >
                            {tool.name}
                            <span className="ml-1 text-[8.5px] uppercase opacity-75">{tool.status === "declared" ? t("beyan") : t("öneri")}</span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>
          );
        })}
        <div ref={bind("tool-tip")} data-hide="1" aria-hidden className="ao-3dlabel absolute left-0 top-0">
          {tipTool && (
            <div className="-translate-x-1/2 -translate-y-[calc(100%+10px)] whitespace-nowrap rounded-md bg-text px-2 py-1 text-[11px] font-medium text-ink shadow-paper">
              {tipTool.name}
              <span className={`ml-1.5 rounded px-1 text-[9px] font-semibold uppercase ${tipTool.status === "declared" ? "bg-ink/20" : "bg-accent"}`}>
                {tipTool.status === "declared" ? t("beyan") : t("öneri")}
              </span>
            </div>
          )}
        </div>
      </div>
    )}
    {camMode === "walk" && (
      <div className="pointer-events-none absolute bottom-3 left-1/2 max-w-[calc(100%-1.5rem)] -translate-x-1/2 rounded-lg bg-panel/95 px-3 py-1.5 text-center text-[11px] text-muted shadow-paper ring-1 ring-line">
        <b className="text-text">{t("Göz hizası")}</b> · {t("W/S ↑/↓ ilerle · A/D yana · Q/E ←/→ dön · sürükle: bak · orta tuş: yürü · Esc: yukarıdan görünüm")}
        <div className="text-[10px]">{t("Klavye için önce sahneye tıklayın veya Tab ile odaklayın; Tab istasyon etiketlerine geçer. Öneri görselleştirmesidir, çalışan bir hat değildir.")}</div>
      </div>
    )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Kamera: odak, yakınlaştırma, göz hizası                               */
/* ------------------------------------------------------------------ */

type OrbitLike = { target: THREE.Vector3; update: () => void };

/** Seçim değişince kamerayı açısını koruyarak seçili bölgeye kaydırır; yakınlaştırma düğmelerini bağlar. */
function OrbitFocus({
  positions,
  focus,
  apiRef,
  w,
  d,
}: {
  positions: Map<string, Pos>;
  focus: string[];
  apiRef: ViewApiRef;
  w: number;
  d: number;
}) {
  const get = useThree((st) => st.get);
  const goal = useRef<THREE.Vector3 | null>(null);
  const key = focus.join("|");
  useEffect(() => {
    const pts = focus.map((id) => positions.get(id)).filter(Boolean) as Pos[];
    if (!pts.length) return;
    goal.current = new THREE.Vector3(pts.reduce((n, p) => n + p.x, 0) / pts.length, 0, pts.reduce((n, p) => n + p.z, 0) / pts.length);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, positions]);
  useEffect(() => {
    const cam = () => get().camera as THREE.OrthographicCamera;
    const zoom = (k: number) => {
      const c = cam();
      c.zoom = THREE.MathUtils.clamp(c.zoom * k, 5, 400);
      c.updateProjectionMatrix();
    };
    apiRef.current = {
      zoomIn: () => zoom(1.25),
      zoomOut: () => zoom(1 / 1.25),
      fit: () => {
        goal.current = new THREE.Vector3(0, 0, 0);
        const c = cam();
        const size = get().size;
        c.zoom = Math.min(size.width / (w * 1.2), size.height / (d * 1.1)) * 0.9;
        c.updateProjectionMatrix();
      },
    };
    return () => {
      apiRef.current = null;
    };
  }, [apiRef, get, w, d]);
  useFrame((_, dt) => {
    const g = goal.current;
    const controls = get().controls as unknown as OrbitLike | null;
    if (!g || !controls) return;
    const t = controls.target;
    const next = t.clone().lerp(g, 1 - Math.exp(-6 * dt));
    const delta = next.clone().sub(t);
    t.copy(next);
    get().camera.position.add(delta);
    controls.update();
    if (t.distanceTo(g) < 0.005) goal.current = null;
  });
  return null;
}

/**
 * Göz hizasında gezinme: sahneyi bir yürüyüşçü gibi dolaşma. Yeni bağımlılık yok;
 * klavye olayları yalnızca sahne odaktayken dinlenir (formdaki yazımı engellemez).
 */
function WalkControls({
  el,
  positions,
  focus,
  bounds,
  onExit,
  apiRef,
}: {
  el: React.RefObject<HTMLDivElement | null>;
  positions: Map<string, Pos>;
  focus: string[];
  bounds: { w: number; d: number };
  onExit: () => void;
  apiRef: ViewApiRef;
}) {
  const get = useThree((st) => st.get);
  const keys = useRef(new Set<string>());
  const look = useRef({ yaw: 0, pitch: -0.12 });
  const start = useRef<{ pos: THREE.Vector3; yaw: number } | null>(null);

  const step = (forward: number, strafe: number) => {
    const cam = get().camera;
    const { yaw } = look.current;
    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);
    cam.position.x = THREE.MathUtils.clamp(cam.position.x + fx * forward + -fz * strafe, -bounds.w / 2, bounds.w / 2);
    cam.position.z = THREE.MathUtils.clamp(cam.position.z + fz * forward + fx * strafe, -bounds.d / 2, bounds.d / 2);
    cam.position.y = EYE;
  };

  // Başlangıç: seçili bölgenin önünde, ona bakarak (yoksa hattın başında).
  const place = (ids: string[]) => {
    const pts = ids.map((id) => positions.get(id)).filter(Boolean) as Pos[];
    const all = [...positions.values()];
    const target = pts.length ? pts : all.filter((p) => p.node.kind === "source").slice(0, 1);
    const p = target[0] ?? all[0];
    if (!p) return;
    const cx = target.reduce((n, q) => n + q.x, 0) / target.length;
    const cz = target.reduce((n, q) => n + q.z, 0) / target.length;
    const pos = new THREE.Vector3(cx - 2.4, EYE, cz + 5.2);
    const yaw = Math.atan2(-(cx - pos.x), -(cz - pos.z));
    start.current = { pos: pos.clone(), yaw };
    look.current = { yaw, pitch: -0.2 };
    get().camera.position.copy(pos);
  };
  const key = focus.join("|");
  useEffect(() => {
    place(focus);
    // Yalnız ilk girişte ve seçim/klavye odağı değişince yeniden konumlan.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  useEffect(() => {
    // Göz hizasına geçişte klavye sahneye gelir (etiket düğmelerindeki odak korunur).
    if (!el.current?.contains(document.activeElement) || document.activeElement === document.body) el.current?.focus({ preventScroll: true });
  }, [el]);

  useEffect(() => {
    const node = el.current;
    if (!node) return;
    const MOVE = new Set(["w", "a", "s", "d", "q", "e", "arrowup", "arrowdown", "arrowleft", "arrowright", "shift"]);
    const down = (e: KeyboardEvent) => {
      // Etiket/araç düğmelerinden gelen tuşlar (ok tuşları, Enter) yürümeyi tetiklemez.
      if (e.target !== node) return;
      const k = e.key.toLowerCase();
      if (k === "escape") {
        e.preventDefault();
        onExit();
        return;
      }
      if (MOVE.has(k)) {
        e.preventDefault();
        keys.current.add(k);
      }
    };
    const up = (e: KeyboardEvent) => keys.current.delete(e.key.toLowerCase());
    const blur = () => keys.current.clear();
    // Sol sürükle: etrafa bak. Orta tuş basılı sürükle: yürü (yukarı/aşağı ileri-geri, sağa/sola yana).
    let drag: { x: number; y: number; walk: boolean } | null = null;
    const pd = (e: PointerEvent) => {
      if (e.button === 1) e.preventDefault();
      drag = { x: e.clientX, y: e.clientY, walk: e.button === 1 };
    };
    const pm = (e: PointerEvent) => {
      if (!drag) return;
      const dx = e.clientX - drag.x;
      const dy = e.clientY - drag.y;
      if (drag.walk) step(-dy * 0.02, dx * 0.02);
      else {
        look.current.yaw -= dx * 0.005;
        look.current.pitch = THREE.MathUtils.clamp(look.current.pitch - dy * 0.004, -1.1, 0.6);
      }
      drag = { ...drag, x: e.clientX, y: e.clientY };
    };
    const pu = () => (drag = null);
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      step(-Math.sign(e.deltaY) * 0.6, 0);
    };
    node.addEventListener("keydown", down);
    node.addEventListener("keyup", up);
    node.addEventListener("blur", blur);
    node.addEventListener("pointerdown", pd);
    window.addEventListener("pointermove", pm);
    window.addEventListener("pointerup", pu);
    node.addEventListener("wheel", wheel, { passive: false });
    return () => {
      node.removeEventListener("keydown", down);
      node.removeEventListener("keyup", up);
      node.removeEventListener("blur", blur);
      node.removeEventListener("pointerdown", pd);
      window.removeEventListener("pointermove", pm);
      window.removeEventListener("pointerup", pu);
      node.removeEventListener("wheel", wheel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [el, onExit]);

  useEffect(() => {
    apiRef.current = {
      zoomIn: () => step(1, 0),
      zoomOut: () => step(-1, 0),
      fit: () => {
        if (!start.current) return;
        get().camera.position.copy(start.current.pos);
        look.current = { yaw: start.current.yaw, pitch: -0.2 };
      },
    };
    return () => {
      apiRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apiRef]);

  const euler = useMemo(() => new THREE.Euler(0, 0, 0, "YXZ"), []);
  useFrame((_, dt) => {
    const k = keys.current;
    const speed = (k.has("shift") ? 5 : 2.6) * dt;
    const turn = 1.8 * dt;
    let f = 0;
    let s = 0;
    if (k.has("w") || k.has("arrowup")) f += speed;
    if (k.has("s") || k.has("arrowdown")) f -= speed;
    if (k.has("d")) s += speed;
    if (k.has("a")) s -= speed;
    if (k.has("q") || k.has("arrowleft")) look.current.yaw += turn;
    if (k.has("e") || k.has("arrowright")) look.current.yaw -= turn;
    if (f || s) step(f, s);
    euler.set(look.current.pitch, look.current.yaw, 0);
    get().camera.quaternion.setFromEuler(euler);
  });
  return null;
}

/**
 * Etiket katmanını her karede kameraya göre konumlandırır: tek DOM katmanı, React yeniden çizimi yok.
 * Çakışan etiketlerden düşük öncelikli olan gizlenir (data-hide); gizli etiket klavye odağını almaya
 * devam eder ve odaklanınca görünür (globals.css: .ao-3dlabel). Göz hizasında uzaktaki etiketler gizlenir.
 */
function Projector({ anchors, walk, tip }: { anchors: Anchors; walk: boolean; tip: () => THREE.Vector3 | undefined }) {
  const v = useMemo(() => new THREE.Vector3(), []);
  const sizes = useRef(new Map<string, { w: number; h: number }>());
  const frame = useRef(0);
  useFrame(({ camera, size }) => {
    // Boyutlar seyrek okunur (yerleşim hesaplatmamak için).
    const measure = frame.current++ % 30 === 0;
    const items: { id: string; el: HTMLElement; prio: number; depth: number; r: [number, number, number, number] }[] = [];
    const tw = tip();
    const tipA = anchors.get("tool-tip");
    if (tw && tipA) tipA.world.copy(tw);
    anchors.forEach(({ world, el, prio }, id) => {
      if (!el) return;
      if (id === "tool-tip" && !tw) {
        el.dataset.hide = "1";
        return;
      }
      v.copy(world).project(camera);
      const onScreen = v.z < 1 && Math.abs(v.x) < 1.15 && Math.abs(v.y) < 1.15;
      const far = walk && camera.position.distanceTo(world) > 11;
      let x = ((v.x + 1) / 2) * size.width;
      const y = ((1 - v.y) / 2) * size.height;
      if (measure || !sizes.current.has(id)) {
        const c = el.firstElementChild as HTMLElement | null;
        sizes.current.set(id, { w: c?.offsetWidth ?? el.offsetWidth, h: c?.offsetHeight ?? el.offsetHeight });
      }
      const { w, h } = sizes.current.get(id)!;
      const lane = id.startsWith("lane:");
      // Şerit adları köşenin soluna yazılır; kadrajdan taşmasın.
      if (lane) x = Math.max(x, w + 14);
      el.style.transform = `translate(${x}px, ${y}px)`;
      if (!onScreen || far || (id === "tool-tip" && !el.firstElementChild)) {
        el.dataset.hide = "1";
        return;
      }
      const r: [number, number, number, number] =
        id === "tool-tip" ? [x - w / 2, y - h - 10, w, h] : lane ? [x - w - 8, y - h / 2, w, h] : [x - w / 2, y + 4, w, h];
      items.push({ id, el, prio: prio + (el.contains(document.activeElement) ? 10 : 0), depth: v.z, r });
    });
    // Öncelik, sonra yakınlık: kazanan yer tutar, ona çarpan gizlenir.
    items.sort((a, b) => b.prio - a.prio || a.depth - b.depth);
    const taken: [number, number, number, number][] = [];
    const pad = 2;
    for (const it of items) {
      const [x, y, w, h] = it.r;
      const hit = it.id !== "tool-tip" && taken.some(([X, Y, W, H]) => x < X + W + pad && x + w + pad > X && y < Y + H + pad && y + h + pad > Y);
      it.el.dataset.hide = hit ? "1" : "0";
      // İpucu geçicidir: etiketleri itmez.
      if (!hit && it.id !== "tool-tip") taken.push(it.r);
    }
  });
  return null;
}

function laneRect(lane: Layout["lanes"][number], minCol: number, maxCol: number, cx: number, cz: number): LaneRect {
  const z0 = lane.rowStart * PZ + lane.laneIndex * LANE_GAP - cz - PZ / 2 + 0.15;
  const z1 = (lane.rowStart + lane.rowCount - 1) * PZ + lane.laneIndex * LANE_GAP - cz + PZ / 2 - 0.15;
  const x0 = minCol * PX - cx - PX / 2 + 0.1;
  const x1 = maxCol * PX - cx + PX / 2 - 0.1;
  return { lane, x0, x1, z0, z1 };
}

/** Ortografik kamerayı izometrik açıya yerleştirir ve sahneyi kadraja sığdırır. */
function CameraRig({ w, d }: { w: number; d: number }) {
  const size = useThree((st) => st.size);
  const controls = useThree((st) => st.controls);
  const get = useThree((st) => st.get);
  useEffect(() => {
    const cam = get().camera as THREE.OrthographicCamera;
    const dir = new THREE.Vector3(Math.sin(AZIMUTH) * Math.cos(ELEVATION), Math.sin(ELEVATION), Math.cos(AZIMUTH) * Math.cos(ELEVATION));
    cam.position.copy(dir.multiplyScalar(80));
    cam.lookAt(0, 0, 0);
    cam.updateMatrixWorld();
    const inv = cam.matrixWorldInverse;
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const x of [-w / 2, w / 2])
      for (const y of [0, 1.4])
        for (const z of [-d / 2, d / 2]) {
          const v = new THREE.Vector3(x, y, z).applyMatrix4(inv);
          minX = Math.min(minX, v.x);
          maxX = Math.max(maxX, v.x);
          minY = Math.min(minY, v.y);
          maxY = Math.max(maxY, v.y);
        }
    cam.zoom = Math.min(size.width / (maxX - minX), size.height / (maxY - minY + 0.8)) * 0.94;
    cam.updateProjectionMatrix();
    const c = controls as unknown as { target?: THREE.Vector3; update?: () => void } | null;
    c?.target?.set(0, 0, 0);
    c?.update?.();
  }, [get, size.width, size.height, w, d, controls]);
  return null;
}

function Scene({
  graph,
  lay,
  scene,
  step,
  animated,
  runtime,
  selected,
  onSelect,
  positions,
  laneRects,
  ctxNodes,
  kbdZone,
  deco,
  onToolHover,
  toolWorld,
}: Topology3DProps & {
  positions: Map<string, Pos>;
  laneRects: LaneRect[];
  ctxNodes: Set<string>;
  kbdZone: string | null;
  onToolHover: (id: string | null, world?: THREE.Vector3) => void;
  toolWorld: Map<string, THREE.Vector3>;
}) {
  const [hovered, setHovered] = useState<string | null>(null);
  const placed = useMemo(() => {
    const zoneTools = new Map(scene.zones.map((z) => [z.nodeId, z.tools]));
    const m = new Map<string, Placed>();
    positions.forEach((p, id) =>
      m.set(id, {
        ...p,
        tex: topTexture(p.node, runtime),
        tools: (zoneTools.get(id) ?? []).map((t) => ({ ...t, tex: toolTexture(t.toolId, t.status) })),
      }),
    );
    return m;
  }, [positions, runtime, scene]);
  useEffect(
    () => () =>
      placed.forEach((p) => {
        p.tex.dispose();
        p.tools.forEach((t) => t.tex.dispose());
      }),
    [placed],
  );

  const simOf = (order: number): SimState =>
    step === null ? "idle" : order < step ? "done" : order === step ? "active" : "pending";
  const orderOf = (id: string) => placed.get(id)?.node.order ?? 0;

  return (
    <group>
      {laneRects.map((r) => (
        <LaneTile key={r.lane.id} r={r} />
      ))}
      {[...placed.values()].map((p) => (
        <Station
          key={p.node.id}
          p={p}
          sim={simOf(p.node.order)}
          hovered={hovered === p.node.id}
          selected={selected === `zone:${p.node.id}`}
          inContext={ctxNodes.has(p.node.id) && selected !== `zone:${p.node.id}`}
          focused={kbdZone === p.node.id}
          selectedTool={selected}
          deco={deco}
          onHover={setHovered}
          onSelect={onSelect}
          onToolHover={onToolHover}
          toolWorld={toolWorld}
        />
      ))}
      {graph.edges.map((e) => {
        const a = placed.get(e.source);
        const b = placed.get(e.target);
        if (!a || !b) return null;
        const so = orderOf(e.source);
        const to = orderOf(e.target);
        return (
          <Conveyor
            key={e.id}
            edge={e}
            points={routeFor(a, b, lay.handles.get(e.id) ?? { sourceHandle: "r", targetHandle: "l" })}
            deco={deco}
            animated={animated}
            hot={step !== null && so < step && to === step}
            dim={step !== null && to > step}
            selected={selected === `flow:${e.id}`}
            onSelect={onSelect}
          />
        );
      })}
    </group>
  );
}

/* ------------------------------------------------------------------ */

function LaneTile({ r }: { r: LaneRect }) {
  const w = r.x1 - r.x0;
  const d = r.z1 - r.z0;
  const color = r.lane.color;
  return (
    <mesh position={[r.x0 + w / 2, -0.02, r.z0 + d / 2]}>
      <boxGeometry args={[w, 0.04, d]} />
      <meshLambertMaterial color={mix(palette.card, color, 0.12)} transparent opacity={0.8} />
      <Edges color={mix(color, palette.card, 0.35)} threshold={15} />
    </mesh>
  );
}

/* ------------------------------------------------------------------ */

/** Zeminde dik açılı yönlendirilen bağlantı; uçları küplerin kenarına kırpılır. */
function routeFor(from: Placed, to: Placed, h: { sourceHandle: string; targetHandle: string }): THREE.Vector3[] {
  const a = new THREE.Vector3(from.x, FLOOR_Y, from.z);
  const b = new THREE.Vector3(to.x, FLOOR_Y, to.z);
  let pts: THREE.Vector3[];
  if (h.sourceHandle === "b" && h.targetHandle === "bt") {
    const zz = a.z + PZ * 0.42;
    pts = [a, new THREE.Vector3(a.x, FLOOR_Y, zz), new THREE.Vector3(b.x, FLOOR_Y, zz), b];
  } else if (Math.abs(a.z - b.z) > 0.01) {
    const mid = (a.z + b.z) / 2;
    pts = [a, new THREE.Vector3(a.x, FLOOR_Y, mid), new THREE.Vector3(b.x, FLOOR_Y, mid), b];
  } else {
    pts = [a, b];
  }
  const clip = (p: THREE.Vector3, toward: THREE.Vector3, r: number) => {
    const d = toward.clone().sub(p);
    return d.length() > r ? p.clone().addScaledVector(d.normalize(), r) : p.clone();
  };
  // Bant kaideden (f × 1.16) çıkar ve hedef kaidenin önünde biter.
  pts[0] = clip(pts[0], pts[1], from.shape.f * 0.58 + 0.04);
  pts[pts.length - 1] = clip(pts[pts.length - 1], pts[pts.length - 2], to.shape.f * 0.58 + 0.1);
  return pts.filter((p, i) => i === 0 || p.distanceTo(pts[i - 1]) > 1e-3);
}
