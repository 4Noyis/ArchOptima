"use client";

import { ContactShadows, Line, OrbitControls, RoundedBox } from "@react-three/drei";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import type { Graph, GraphEdge, GraphNode } from "@/lib/engine/types";
import { edgeKindColor, kindColor, palette } from "@/lib/theme";
import { NODE_WIDTH, type Layout } from "../diagram/layout";
import type { SimState } from "../diagram/parts";
import { cardTexture, checkTexture, laneLabelTexture } from "./textures";

/** 1 sahne birimi = 100 yerleşim pikseli. */
const S = 0.01;
const BLOCK_H = 0.2;
const TOP = BLOCK_H + 0.004;

export type Topology3DProps = {
  graph: Graph;
  lay: Layout;
  step: number | null;
  animated: boolean;
  runtime?: string;
};

type Placed = { node: GraphNode; x: number; z: number; w: number; d: number; tex: THREE.CanvasTexture };

const mix = (a: string, b: string, t: number) => `#${new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString()}`;

export default function Topology3D(props: Topology3DProps) {
  // Kanvas dokuları web fontları yüklendikten sonra çizilmeli.
  const [fontsReady, setFontsReady] = useState(false);
  useEffect(() => {
    let alive = true;
    document.fonts.ready.then(() => alive && setFontsReady(true));
    return () => {
      alive = false;
    };
  }, []);

  const bounds = useMemo(() => {
    const maxX = Math.max(...props.lay.lanes.map((l) => l.x + l.width));
    const maxZ = Math.max(...props.lay.lanes.map((l) => l.y + l.height));
    return { cx: (maxX * S) / 2, cz: (maxZ * S) / 2, w: maxX * S, d: maxZ * S };
  }, [props.lay]);

  const dist = Math.max(bounds.w * 0.95, bounds.d * 1.7, 8);

  return (
    <Canvas
      shadows={false}
      flat
      dpr={[1, 2]}
      camera={{ position: [0, dist * 0.78, dist * 0.72], fov: 34, near: 0.1, far: 200 }}
      gl={{ antialias: true }}
      fallback={<div className="grid h-full place-items-center text-sm text-muted">Tarayıcınız WebGL desteklemiyor; 2D görünümü kullanın.</div>}
    >
      <color attach="background" args={[palette.paper]} />
      <fog attach="fog" args={[palette.paper, dist * 2, dist * 4]} />
      <hemisphereLight args={["#fffaf1", "#efe2cf", 1.25]} />
      <directionalLight position={[6, 12, 8]} intensity={1.5} color="#fff1df" />
      <directionalLight position={[-8, 6, -4]} intensity={0.35} color="#f3d9c4" />

      {fontsReady && <Scene {...props} bounds={bounds} />}
      <CameraRig w={bounds.w} d={bounds.d} />

      <mesh rotation-x={-Math.PI / 2} position-y={-0.081}>
        <planeGeometry args={[400, 400]} />
        <meshBasicMaterial color={palette.paper} />
      </mesh>
      <ContactShadows position={[0, -0.08, 0]} scale={[bounds.w + 6, bounds.d + 6]} opacity={0.22} blur={2.6} far={1.6} color="#6b4a32" />
      <OrbitControls
        makeDefault
        enableDamping
        dampingFactor={0.08}
        maxPolarAngle={1.22}
        minDistance={3}
        maxDistance={dist * 2}
        target={[0, 0, 0]}
      />
    </Canvas>
  );
}

/** Sahneyi kadraja tam sığdıran kamera: genişlik ve derinlik için gereken uzaklığın büyüğü. */
function CameraRig({ w, d }: { w: number; d: number }) {
  const size = useThree((st) => st.size);
  const controls = useThree((st) => st.controls);
  const get = useThree((st) => st.get);
  useEffect(() => {
    // Kamera, three.js'in değiştirilebilir nesnesidir; React durumundan değil sahneden alınır.
    const cam = get().camera as THREE.PerspectiveCamera;
    const elev = THREE.MathUtils.degToRad(56);
    const vfov = THREE.MathUtils.degToRad(cam.fov);
    const aspect = size.width / size.height;
    const hfov = 2 * Math.atan(Math.tan(vfov / 2) * aspect);
    const distW = (w / 2 + 0.4) / Math.tan(hfov / 2);
    const distD = ((d * Math.sin(elev) + 0.6) / 2) / Math.tan(vfov / 2) + (d / 2) * Math.cos(elev);
    const dist = Math.max(distW, distD) * 1.02;
    cam.position.set(0, dist * Math.sin(elev), dist * Math.cos(elev));
    cam.near = 0.1;
    cam.far = dist * 6;
    cam.lookAt(0, 0, 0);
    cam.updateProjectionMatrix();
    const c = controls as unknown as { target?: THREE.Vector3; update?: () => void } | null;
    c?.target?.set(0, 0, 0);
    c?.update?.();
  }, [get, size.width, size.height, w, d, controls]);
  return null;
}

function Scene({ graph, lay, step, animated, runtime, bounds }: Topology3DProps & { bounds: { cx: number; cz: number } }) {
  const [hovered, setHovered] = useState<string | null>(null);

  const placed = useMemo(() => {
    const m = new Map<string, Placed>();
    for (const n of graph.nodes) {
      const p = lay.positions.get(n.id) ?? { x: 0, y: 0 };
      const { tex, depthPx } = cardTexture(n, runtime);
      m.set(n.id, {
        node: n,
        tex,
        w: NODE_WIDTH * S,
        d: depthPx * S,
        x: (p.x + NODE_WIDTH / 2) * S - bounds.cx,
        z: (p.y + depthPx / 2) * S - bounds.cz,
      });
    }
    return m;
  }, [graph, lay, runtime, bounds]);

  useEffect(() => () => placed.forEach((p) => p.tex.dispose()), [placed]);

  const check = useMemo(() => checkTexture(), []);
  const orderOf = (id: string) => placed.get(id)?.node.order ?? 0;
  const simOf = (order: number): SimState =>
    step === null ? "idle" : order < step ? "done" : order === step ? "active" : "pending";

  return (
    <group>
      {lay.lanes.map((l) => (
        <Lane key={l.id} lane={l} cx={bounds.cx} cz={bounds.cz} />
      ))}
      {[...placed.values()].map((p) => (
        <Block
          key={p.node.id}
          p={p}
          sim={simOf(p.node.order)}
          hovered={hovered === p.node.id}
          onHover={setHovered}
          check={check}
        />
      ))}
      {graph.edges.map((e) => {
        const a = placed.get(e.source);
        const b = placed.get(e.target);
        if (!a || !b) return null;
        const so = orderOf(e.source);
        const to = orderOf(e.target);
        return (
          <Edge3D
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

function Lane({ lane, cx, cz }: { lane: Layout["lanes"][number]; cx: number; cz: number }) {
  const label = useMemo(() => laneLabelTexture(lane.label, lane.color), [lane.label, lane.color]);
  useEffect(() => () => label.tex.dispose(), [label]);
  const w = lane.width * S;
  const d = lane.height * S;
  const x = lane.x * S + w / 2 - cx;
  const z = lane.y * S + d / 2 - cz;
  const lh = 0.2;
  return (
    <group position={[x, 0, z]}>
      <RoundedBox args={[w, 0.08, d]} radius={0.035} smoothness={3} position-y={-0.04}>
        <meshStandardMaterial color={mix(palette.card, lane.color, 0.07)} roughness={0.95} />
      </RoundedBox>
      {/* şeridin ön kenarındaki renkli kâğıt bandı */}
      <mesh position={[0, -0.02, d / 2 + 0.002]}>
        <planeGeometry args={[w - 0.1, 0.05]} />
        <meshStandardMaterial color={lane.color} roughness={0.9} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[-w / 2 + 0.16 + (lh * label.aspect) / 2, 0.003, -d / 2 + 0.17]}>
        <planeGeometry args={[lh * label.aspect, lh]} />
        <meshBasicMaterial map={label.tex} transparent toneMapped={false} />
      </mesh>
    </group>
  );
}

function Block({
  p,
  sim,
  hovered,
  onHover,
  check,
}: {
  p: Placed;
  sim: SimState;
  hovered: boolean;
  onHover: (id: string | null) => void;
  check: THREE.Texture;
}) {
  const group = useRef<THREE.Group>(null);
  const body = useRef<THREE.MeshStandardMaterial>(null);
  const top = useRef<THREE.MeshBasicMaterial>(null);
  const color = kindColor[p.node.kind];
  const isGate = p.node.kind === "gate" || p.node.gate;
  const bodyColor = useMemo(() => mix(palette.dune, color, isGate || p.node.kind === "env" ? 0.45 : 0.22), [color, isGate, p.node.kind]);

  useFrame(({ clock }, dt) => {
    if (!group.current || !body.current || !top.current) return;
    const lift = sim === "active" ? 0.32 : hovered ? 0.12 : 0;
    group.current.position.y = THREE.MathUtils.damp(group.current.position.y, lift, 8, dt);
    const pulse = sim === "active" ? 0.25 + 0.2 * Math.sin(clock.elapsedTime * 6) : 0;
    body.current.emissiveIntensity = pulse;
    const op = sim === "pending" ? 0.4 : 1;
    body.current.opacity = THREE.MathUtils.damp(body.current.opacity, op, 6, dt);
    top.current.opacity = body.current.opacity;
  });

  const onOver = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    onHover(p.node.id);
    document.body.style.cursor = "pointer";
  };
  const onOut = () => {
    onHover(null);
    document.body.style.cursor = "";
  };

  return (
    <group position={[p.x, 0, p.z]}>
      <group ref={group}>
        <RoundedBox
          args={[p.w, BLOCK_H, p.d]}
          radius={0.05}
          smoothness={4}
          position-y={BLOCK_H / 2}
          onPointerOver={onOver}
          onPointerOut={onOut}
        >
          <meshStandardMaterial ref={body} color={bodyColor} emissive={color} emissiveIntensity={0} roughness={0.85} transparent />
        </RoundedBox>
        <mesh rotation-x={-Math.PI / 2} position-y={TOP}>
          <planeGeometry args={[p.w - 0.02, p.d - 0.02]} />
          <meshBasicMaterial ref={top} map={p.tex} transparent toneMapped={false} />
        </mesh>
        {sim === "done" && (
          <mesh rotation-x={-Math.PI / 2} position={[p.w / 2 - 0.06, TOP + 0.01, -p.d / 2 + 0.06]}>
            <circleGeometry args={[0.09, 24]} />
            <meshBasicMaterial map={check} transparent toneMapped={false} />
          </mesh>
        )}
      </group>
    </group>
  );
}

/* ------------------------------------------------------------------ */

function anchor(p: Placed, h: string): THREE.Vector3 {
  const left = p.x - p.w / 2;
  const front = p.z + p.d / 2;
  const back = p.z - p.d / 2;
  switch (h) {
    case "r":
      return new THREE.Vector3(p.x + p.w / 2, TOP * 0.6, p.z);
    case "l":
      return new THREE.Vector3(left, TOP * 0.6, p.z);
    case "b":
      return new THREE.Vector3(left + p.w * 0.65, TOP * 0.6, front);
    case "bt":
      return new THREE.Vector3(left + p.w * 0.35, TOP * 0.6, front);
    default: // "t"
      return new THREE.Vector3(p.x, TOP * 0.6, back);
  }
}

function curveFor(from: Placed, to: Placed, h: { sourceHandle: string; targetHandle: string }) {
  const a = anchor(from, h.sourceHandle);
  const b = anchor(to, h.targetHandle);
  const dist = a.distanceTo(b);
  const lift = 0.18 + Math.min(1.1, dist * 0.09);
  let c1: THREE.Vector3;
  let c2: THREE.Vector3;
  if (h.sourceHandle === "b" && h.targetHandle === "bt") {
    c1 = a.clone().add(new THREE.Vector3(0, lift + 0.2, 0.9));
    c2 = b.clone().add(new THREE.Vector3(0, lift + 0.2, 0.9));
  } else if (h.sourceHandle === "b") {
    const k = Math.max(0.45, Math.abs(b.z - a.z) * 0.5);
    c1 = a.clone().add(new THREE.Vector3(0, lift, k));
    c2 = b.clone().add(new THREE.Vector3(0, lift, -k));
  } else {
    const k = Math.max(0.35, Math.abs(b.x - a.x) * 0.4);
    c1 = a.clone().add(new THREE.Vector3(k, lift, 0));
    c2 = b.clone().add(new THREE.Vector3(-k, lift, 0));
  }
  return new THREE.CubicBezierCurve3(a, c1, c2, b);
}

function Edge3D({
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
  const curve = useMemo(() => curveFor(from, to, handles), [from, to, handles]);
  const points = useMemo(() => curve.getPoints(48), [curve]);
  const arrow = useMemo(() => {
    const end = curve.getPointAt(1);
    const tan = curve.getTangentAt(0.98).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), tan);
    return { pos: end.clone().addScaledVector(tan, -0.05), q };
  }, [curve]);
  const line = useRef<React.ComponentRef<typeof Line>>(null);
  const dashed = edge.kind === "sync" || edge.kind === "monitor";

  useFrame((_, dt) => {
    if (animated && line.current && !dashed) line.current.material.dashOffset -= dt * 0.6;
  });

  const opacity = dim ? 0.15 : hot ? 1 : 0.75;
  const count = !animated || dim ? 0 : edge.kind === "flow" || edge.kind === "promote" ? 2 : 1;

  return (
    <group>
      <Line
        ref={line}
        points={points}
        color={color}
        lineWidth={hot ? 3.2 : 1.8}
        transparent
        opacity={opacity}
        dashed={dashed || animated}
        dashSize={dashed ? 0.08 : 0.16}
        gapSize={dashed ? 0.07 : animated ? 0.06 : 0}
      />
      <mesh position={arrow.pos} quaternion={arrow.q}>
        <coneGeometry args={[0.045, 0.12, 12]} />
        <meshStandardMaterial color={color} transparent opacity={opacity} />
      </mesh>
      {count > 0 && <Particles curve={curve} color={color} count={count} hot={hot} kind={edge.kind} />}
    </group>
  );
}

function Particles({ curve, color, count, hot, kind }: { curve: THREE.Curve<THREE.Vector3>; color: string; count: number; hot: boolean; kind: GraphEdge["kind"] }) {
  const refs = useRef<(THREE.Mesh | null)[]>([]);
  const dur = kind === "sync" ? 3.2 : kind === "monitor" ? 2.6 : 1.8;
  const tmp = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ clock }) => {
    refs.current.forEach((m, i) => {
      if (!m) return;
      const t = ((clock.elapsedTime / dur + i / count) % 1 + 1) % 1;
      curve.getPointAt(t, tmp);
      m.position.copy(tmp);
      const s = 0.6 + 0.4 * Math.sin(t * Math.PI);
      m.scale.setScalar(s);
    });
  });
  return (
    <>
      {Array.from({ length: count }).map((_, i) => (
        <mesh key={i} ref={(el) => void (refs.current[i] = el)}>
          <sphereGeometry args={[hot ? 0.065 : 0.05, 16, 16]} />
          <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.6} roughness={0.4} />
        </mesh>
      ))}
    </>
  );
}
