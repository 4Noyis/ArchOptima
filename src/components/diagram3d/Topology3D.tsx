"use client";

import { ContactShadows, Edges, Line, OrbitControls } from "@react-three/drei";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import type { Graph, GraphEdge, GraphNode } from "@/lib/engine/types";
import { edgeKindColor, kindColor, palette } from "@/lib/theme";
import type { Layout } from "../diagram/layout";
import type { SimState } from "../diagram/parts";
import { topTexture } from "./textures";

/* İzometrik mimari çizim: ızgara aralıkları (sahne birimi) */
const PX = 2.5;
const PZ = 2.5;
const LANE_GAP = 1.1;
const FLOOR_Y = 0.035;
/** Kamera açısı: azimut +z'den +x'e, yükseklik yerden. */
const AZIMUTH = THREE.MathUtils.degToRad(34);
const ELEVATION = THREE.MathUtils.degToRad(33);

export type Topology3DProps = {
  graph: Graph;
  lay: Layout;
  step: number | null;
  animated: boolean;
  runtime?: string;
  selected: string | null;
  onSelect: (id: string | null) => void;
};

type Shape = { kind: "box" | "cylinder"; f: number; h: number };
type Pos = { node: GraphNode; x: number; z: number; shape: Shape };
type Placed = Pos & { tex: THREE.CanvasTexture };
/** Etiket katmanı: dünya konumu → ekran konumu, her karede kameradan yansıtılır. */
type Anchors = Map<string, { world: THREE.Vector3; el: HTMLElement | null }>;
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
  // Kanvas dokuları web fontları yüklendikten sonra çizilir.
  const [fontsReady, setFontsReady] = useState(false);
  useEffect(() => {
    let alive = true;
    document.fonts.ready.then(() => alive && setFontsReady(true));
    return () => {
      alive = false;
    };
  }, []);

  const { graph, lay, step, selected, onSelect } = props;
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

  // Etiket bağlantı noktaları: küpün kameraya bakan alt kenarı; şerit adı şeridin ön-sol köşesi.
  const anchors = useMemo<Anchors>(() => {
    const m: Anchors = new Map();
    positions.forEach((p, id) => {
      const r = p.shape.f * 0.62;
      m.set(id, { world: new THREE.Vector3(p.x + Math.sin(AZIMUTH) * r, 0, p.z + Math.cos(AZIMUTH) * r), el: null });
    });
    laneRects.forEach((b) => m.set(`lane:${b.lane.id}`, { world: new THREE.Vector3(b.x0 + 0.1, 0, b.z1 - 0.05), el: null }));
    return m;
  }, [positions, laneRects]);
  const bind = (id: string) => (el: HTMLElement | null) => {
    const a = anchors.get(id);
    if (a) a.el = el;
  };
  const simOf = (order: number): SimState => (step === null ? "idle" : order < step ? "done" : order === step ? "active" : "pending");

  return (
    <div className="relative h-full w-full">
    <Canvas
      orthographic
      flat
      dpr={[1, 2]}
      camera={{ position: [30, 30, 30], zoom: 40, near: 0.1, far: 1000 }}
      gl={{ antialias: true, alpha: true }}
      fallback={<div className="grid h-full place-items-center text-sm text-muted">Tarayıcınız WebGL desteklemiyor; 2D görünümü kullanın.</div>}
    >
      <ambientLight intensity={0.95} color="#fff6ea" />
      <directionalLight position={[4, 10, 7]} intensity={1.15} color="#fff1df" />
      <directionalLight position={[-6, 4, -3]} intensity={0.25} color="#f2d7c2" />

      {fontsReady && <Scene {...props} positions={positions} laneRects={laneRects} />}
      <Projector anchors={anchors} />

      <ContactShadows position={[0, -0.01, 0]} scale={[extent.w + 4, extent.d + 4]} opacity={0.28} blur={2.2} far={1.6} color="#5d3f2a" />
      <CameraRig w={extent.w} d={extent.d} />
      <OrbitControls makeDefault enableDamping dampingFactor={0.1} maxPolarAngle={1.35} target={[0, 0, 0]} />
    </Canvas>

    {fontsReady && (
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {laneRects.map(({ lane }) => (
          <div
            key={lane.id}
            ref={bind(`lane:${lane.id}`)}
            className="absolute left-0 top-0 whitespace-nowrap font-mono text-[10px] font-semibold uppercase tracking-[0.14em]"
            style={{ color: lane.color, visibility: "hidden" }}
          >
            <span className="-ml-2 inline-block -translate-x-full -translate-y-1/2 rounded bg-panel/90 px-1.5 py-0.5 ring-1 ring-line">{lane.label}</span>
          </div>
        ))}
        {[...positions.values()].map(({ node }) => {
          const sim = simOf(node.order);
          const isSel = selected === node.id;
          return (
            <div key={node.id} ref={bind(node.id)} className="absolute left-0 top-0" style={{ visibility: "hidden" }}>
              <button
                onClick={() => onSelect(isSel ? null : node.id)}
                className={`pointer-events-auto flex -translate-x-1/2 translate-y-1 items-center gap-1 whitespace-nowrap rounded px-1.5 py-px text-[10.5px] font-semibold leading-tight transition-opacity ${
                  isSel ? "bg-accent text-white shadow-paper" : "bg-panel/90 text-text ring-1 ring-line hover:ring-accent/70"
                }`}
                style={{ opacity: sim === "pending" ? 0.35 : 1 }}
              >
                {sim === "done" && <span className="text-env">✓</span>}
                {sim === "active" && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent" />}
                {node.label}
                {(node.kind === "gate" || node.gate) && <span className={isSel ? "text-white/80" : "text-gate"}>◆</span>}
              </button>
            </div>
          );
        })}
      </div>
    )}
    </div>
  );
}

/** Etiket katmanını her karede kameraya göre konumlandırır: tek DOM katmanı, React yeniden çizimi yok. */
function Projector({ anchors }: { anchors: Anchors }) {
  const v = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera, size }) => {
    anchors.forEach(({ world, el }, id) => {
      if (!el) return;
      v.copy(world).project(camera);
      const visible = v.z < 1 && Math.abs(v.x) < 1.2 && Math.abs(v.y) < 1.2;
      el.style.visibility = visible ? "visible" : "hidden";
      let x = ((v.x + 1) / 2) * size.width;
      // Şerit adları köşenin soluna yazılır; kadrajdan taşmasın.
      if (id.startsWith("lane:")) x = Math.max(x, el.offsetWidth + 14);
      el.style.transform = `translate(${x}px, ${((1 - v.y) / 2) * size.height}px)`;
    });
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
  step,
  animated,
  runtime,
  selected,
  onSelect,
  positions,
  laneRects,
}: Topology3DProps & { positions: Map<string, Pos>; laneRects: LaneRect[] }) {
  const [hovered, setHovered] = useState<string | null>(null);
  const placed = useMemo(() => {
    const m = new Map<string, Placed>();
    positions.forEach((p, id) => m.set(id, { ...p, tex: topTexture(p.node, runtime) }));
    return m;
  }, [positions, runtime]);
  useEffect(() => () => placed.forEach((p) => p.tex.dispose()), [placed]);

  const simOf = (order: number): SimState =>
    step === null ? "idle" : order < step ? "done" : order === step ? "active" : "pending";
  const orderOf = (id: string) => placed.get(id)?.node.order ?? 0;

  return (
    <group>
      {laneRects.map((r) => (
        <LaneTile key={r.lane.id} r={r} />
      ))}
      {[...placed.values()].map((p) => (
        <Cube
          key={p.node.id}
          p={p}
          sim={simOf(p.node.order)}
          hovered={hovered === p.node.id}
          selected={selected === p.node.id}
          onHover={setHovered}
          onSelect={onSelect}
        />
      ))}
      {graph.edges.map((e) => {
        const a = placed.get(e.source);
        const b = placed.get(e.target);
        if (!a || !b) return null;
        const so = orderOf(e.source);
        const to = orderOf(e.target);
        return (
          <FloorEdge
            key={e.id}
            edge={e}
            from={a}
            to={b}
            handles={lay.handles.get(e.id) ?? { sourceHandle: "r", targetHandle: "l" }}
            animated={animated}
            hot={step !== null && so < step && to === step}
            dim={step !== null && to > step}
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

type Mat = THREE.MeshLambertMaterial | THREE.MeshBasicMaterial;

function Cube({
  p,
  sim,
  hovered,
  selected,
  onHover,
  onSelect,
}: {
  p: Placed;
  sim: SimState;
  hovered: boolean;
  selected: boolean;
  onHover: (id: string | null) => void;
  onSelect: (id: string | null) => void;
}) {
  const group = useRef<THREE.Group>(null);
  const mats = useRef<(Mat | null)[]>([]);
  const { node, shape } = p;
  const color = kindColor[node.kind];
  const side = useMemo(() => mix(palette.card, color, 0.5), [color]);
  const edge = useMemo(() => mix(color, palette.ink, 0.35), [color]);
  const { f, h } = shape;

  useFrame(({ clock }, dt) => {
    if (!group.current) return;
    const lift = sim === "active" ? 0.45 : selected ? 0.2 : hovered ? 0.12 : 0;
    group.current.position.y = THREE.MathUtils.damp(group.current.position.y, lift, 9, dt);
    const opacity = sim === "pending" ? 0.32 : 1;
    const glow = sim === "active" ? 0.25 + 0.2 * Math.sin(clock.elapsedTime * 6) : 0;
    for (const m of mats.current) {
      if (!m) continue;
      m.opacity = THREE.MathUtils.damp(m.opacity, opacity, 6, dt);
      if (m instanceof THREE.MeshLambertMaterial) m.emissiveIntensity = glow;
    }
  });

  const handlers = {
    onPointerOver: (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation();
      onHover(node.id);
      document.body.style.cursor = "pointer";
    },
    onPointerOut: () => {
      onHover(null);
      document.body.style.cursor = "";
    },
    onClick: (e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation();
      if (e.delta > 6) return; // döndürme sürüklemesi tıklama sayılmaz
      onSelect(selected ? null : node.id);
    },
  };

  const setMat = (i: number) => (m: Mat | null) => {
    mats.current[i] = m;
  };
  const sideMat = (i: number) => (
    <meshLambertMaterial key={i} ref={setMat(i)} attach={`material-${i}`} color={side} emissive={color} emissiveIntensity={0} transparent />
  );
  const topMat = (i: number) => <meshBasicMaterial key={i} ref={setMat(i)} attach={`material-${i}`} map={p.tex} transparent toneMapped={false} />;

  return (
    <group position={[p.x, 0, p.z]}>
      {selected && (
        <mesh rotation-x={-Math.PI / 2} position-y={0.012}>
          <ringGeometry args={[f * 0.78, f * 0.78 + 0.09, 64]} />
          <meshBasicMaterial color={palette.clay} toneMapped={false} />
        </mesh>
      )}
      <group ref={group}>
        {shape.kind === "box" ? (
          <mesh position-y={h / 2} {...handlers}>
            <boxGeometry args={[f, h, f]} />
            {[0, 1, 3, 4, 5].map(sideMat)}
            {topMat(2)}
            <Edges color={edge} threshold={15} />
          </mesh>
        ) : (
          <mesh position-y={h / 2} {...handlers}>
            <cylinderGeometry args={[f / 2, f / 2, h, 48]} />
            {[0, 2].map(sideMat)}
            {topMat(1)}
            <Edges color={edge} threshold={20} />
          </mesh>
        )}
      </group>
    </group>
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
  pts[0] = clip(pts[0], pts[1], from.shape.f / 2 + 0.08);
  pts[pts.length - 1] = clip(pts[pts.length - 1], pts[pts.length - 2], to.shape.f / 2 + 0.14);
  return pts.filter((p, i) => i === 0 || p.distanceTo(pts[i - 1]) > 1e-3);
}

function FloorEdge({
  edge,
  from,
  to,
  handles,
  animated,
  hot,
  dim,
}: {
  edge: GraphEdge;
  from: Placed;
  to: Placed;
  handles: { sourceHandle: string; targetHandle: string };
  animated: boolean;
  hot: boolean;
  dim: boolean;
}) {
  const color = edgeKindColor[edge.kind];
  const points = useMemo(() => routeFor(from, to, handles), [from, to, handles]);
  const path = useMemo(() => {
    const cp = new THREE.CurvePath<THREE.Vector3>();
    for (let i = 1; i < points.length; i++) cp.add(new THREE.LineCurve3(points[i - 1], points[i]));
    return cp;
  }, [points]);
  const arrow = useMemo(() => {
    const end = points[points.length - 1];
    const prev = points[points.length - 2];
    const dir = end.clone().sub(prev).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    return { pos: end.clone().addScaledVector(dir, 0.04), q };
  }, [points]);
  const line = useRef<React.ComponentRef<typeof Line>>(null);
  const dashed = edge.kind === "sync" || edge.kind === "monitor";

  useFrame((_, dt) => {
    if (animated && line.current && !dashed) line.current.material.dashOffset -= dt * 0.8;
  });

  const opacity = dim ? 0.15 : hot ? 1 : 0.85;
  const count = !animated || dim ? 0 : edge.kind === "flow" || edge.kind === "promote" ? 2 : 1;

  return (
    <group>
      <Line
        ref={line}
        points={points}
        color={color}
        lineWidth={hot ? 3.4 : 2}
        transparent
        opacity={opacity}
        dashed={dashed || animated}
        dashSize={dashed ? 0.1 : 0.22}
        gapSize={dashed ? 0.09 : animated ? 0.08 : 0}
      />
      <mesh position={arrow.pos} quaternion={arrow.q}>
        <coneGeometry args={[0.08, 0.2, 14]} />
        <meshBasicMaterial color={color} transparent opacity={opacity} toneMapped={false} />
      </mesh>
      {count > 0 && <Particles path={path} color={color} count={count} hot={hot} kind={edge.kind} />}
    </group>
  );
}

function Particles({ path, color, count, hot, kind }: { path: THREE.Curve<THREE.Vector3>; color: string; count: number; hot: boolean; kind: GraphEdge["kind"] }) {
  const refs = useRef<(THREE.Mesh | null)[]>([]);
  const dur = (kind === "sync" ? 3.2 : kind === "monitor" ? 2.6 : 1.8) * Math.max(0.7, path.getLength() / 2.5);
  const tmp = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ clock }) => {
    refs.current.forEach((m, i) => {
      if (!m) return;
      const t = (((clock.elapsedTime / dur + i / count) % 1) + 1) % 1;
      path.getPointAt(t, tmp);
      m.position.set(tmp.x, tmp.y + 0.06, tmp.z);
    });
  });
  return (
    <>
      {Array.from({ length: count }).map((_, i) => (
        <mesh key={i} ref={(el) => void (refs.current[i] = el)}>
          <sphereGeometry args={[hot ? 0.09 : 0.07, 16, 16]} />
          <meshBasicMaterial color={color} toneMapped={false} />
        </mesh>
      ))}
    </>
  );
}
