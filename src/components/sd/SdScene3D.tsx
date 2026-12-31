"use client";

/**
 * Sistem tasarımı 3D "fabrika" sahnesi: 2D haritadaki masanın aynısı. Bileşenler beyaz maket kartonundan
 * makineler, bağlantılar karton şeritlerdir; üstlerindeki çizginin rengi ve deseni 2D'dekiyle aynıdır.
 * Bu bir tasarım görselleştirmesidir: çalışan bir sistemi ya da ölçülmüş trafiği göstermez.
 */
import { OrbitControls, OrthographicCamera } from "@react-three/drei";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { SdEdge, SdNode, SdTool } from "@/lib/schema";
import { readableHex, type Logo } from "@/lib/logos";
import { edgeKey, edgeMeta, edgeSel, kindMeta, nodeSel, type SdDraft, type Shape } from "@/lib/sd/model";
import { sdLogos } from "@/lib/sd/logos";
import { useT } from "@/i18n/context";
import { mat } from "@/lib/theme";
import { KindMark } from "./KindMark";
import type { ViewApiRef } from "./viewApi";

/** Mattaki bir ızgara karesi. Kaideler ve aralıkları karenin katıdır; kenarları hep çizgiye oturur. */
const SQ = 0.7;
const SX = SQ * 5;
const SZ = SQ * 4;
/** Kaidenin yarı genişliği ve yarı derinliği (3 × 2 kare). */
const HALF = SQ * 1.5;
const HALF_Z = SQ;

type P = { x: number; z: number };

function useCenter(nodes: SdNode[]) {
  return useMemo(() => {
    if (!nodes.length) return { pos: new Map<string, P>(), w: SQ * 7, d: SQ * 6 };
    const xs = nodes.map((n) => n.at[0]);
    const zs = nodes.map((n) => n.at[1]);
    const cx = ((Math.min(...xs) + Math.max(...xs)) / 2) * SX;
    const cz = ((Math.min(...zs) + Math.max(...zs)) / 2) * SZ;
    const w = (Math.max(...xs) - Math.min(...xs)) * SX + SQ * 7;
    const d = (Math.max(...zs) - Math.min(...zs)) * SZ + SQ * 6;
    const pos = new Map<string, P>(nodes.map((n) => [n.id, { x: n.at[0] * SX - cx, z: n.at[1] * SZ - cz }]));
    return { pos, w, d };
  }, [nodes]);
}

/* ------------------------------------------------------------------ */
/* Doku yardımcıları                                                    */
/* ------------------------------------------------------------------ */

const texCache = new Map<string, THREE.CanvasTexture>();
function logoTexture(id: string, logo: Logo): THREE.CanvasTexture {
  const hit = texCache.get(id);
  if (hit) return hit;
  const s = 128;
  const c = document.createElement("canvas");
  c.width = s;
  c.height = s;
  const ctx = c.getContext("2d")!;
  // Kesik köşeli karton etiket; kalınlığı altta.
  ctx.fillStyle = mat.foamEdge;
  ctx.fillRect(4, 12, s - 8, s - 16);
  ctx.fillStyle = mat.foam;
  ctx.fillRect(4, 4, s - 8, s - 16);
  const color = readableHex(logo.hex);
  if (logo.kind === "icon") {
    ctx.save();
    ctx.translate(s * 0.2, s * 0.17);
    ctx.scale((s * 0.6) / 24, (s * 0.6) / 24);
    ctx.fillStyle = color;
    ctx.fill(new Path2D(logo.path));
    ctx.restore();
  } else {
    ctx.fillStyle = color;
    ctx.font = `700 ${logo.text.length > 2 ? 34 : 46}px system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(logo.text, s / 2, s / 2 - 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  texCache.set(id, t);
  return t;
}

/** Matın üst yüzü: ızgara, ön ve sol kenarda sayılı sarı cetvel. Tek doku olduğundan yakınlaşınca da keskin kalır. */
function matTexture(w: number, d: number): THREE.CanvasTexture {
  const [cols, rows] = [Math.round(w / SQ), Math.round(d / SQ)];
  const px = Math.min(72, Math.floor(4096 / Math.max(cols, rows)));
  const c = document.createElement("canvas");
  c.width = cols * px;
  c.height = rows * px;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = mat.mat;
  ctx.fillRect(0, 0, c.width, c.height);
  const line = (color: string, x: number, y: number, lw: number, lh: number) => {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), lw, lh);
  };
  // Beşli çizgiler ilk kaidenin sol ve arka kenarından sayılır.
  const major = (i: number, from: number) => (i - from + 100) % 5 === 0;
  for (let i = 0; i <= cols; i++) line(major(i, 2) ? mat.line : `${mat.line}70`, i * px - 1, 0, 2, c.height);
  for (let i = 0; i <= rows; i++) line(major(i, 2) ? mat.line : `${mat.line}70`, 0, i * px - 1, c.width, 2);
  ctx.font = `600 ${px * 0.42}px ${getComputedStyle(document.body).getPropertyValue("--font-condensed") || "sans-serif"}`;
  const [left, bottom] = [px * 0.75, c.height - px * 0.75];
  line(mat.mat, 0, 0, left, c.height);
  line(mat.mat, 0, bottom, c.width, c.height - bottom);
  line(mat.cutter, left, 0, 4, bottom + 4);
  line(mat.cutter, left, bottom, c.width - left, 4);
  for (let i = 2; i <= cols; i++) {
    line(mat.cutter, i * px - 1, bottom, 3, px * (major(i, 2) ? 0.42 : 0.2));
    if (major(i, 2)) ctx.fillText(String(i - 2), i * px + 8, bottom + px * 0.55);
  }
  for (let i = 2; i < rows; i++) {
    const long = px * (major(i, 2) ? 0.42 : 0.2);
    line(mat.cutter, left - long, i * px - 1, long, 3);
    if (major(i, 2)) ctx.fillText(String(i - 2), 6, i * px + px * 0.5);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/* ------------------------------------------------------------------ */
/* Makineler                                                            */
/* ------------------------------------------------------------------ */

/** Beyaz karton ya da ailenin renkli fon kartonu; ikisi de aynı ışığı alır. */
type Paint = { color?: string; opacity: number };
// three.js `transparent` değerinin sonradan değişmesini görmez: solma başlayınca malzeme `key` ile yeniden kurulur.
const Card = ({ color = mat.foam, opacity }: Paint) => <meshLambertMaterial key={opacity < 1 ? 1 : 0} color={color} transparent={opacity < 1} opacity={opacity} />;
/** Işık almayan çizgi: rengi 2D haritadakiyle aynı kalır. */
const Ink = ({ color, opacity }: Paint) => <meshBasicMaterial key={opacity < 1 ? 1 : 0} color={color} transparent={opacity < 1} opacity={opacity} />;

/** Gövde beyaz maket kartonudur; türü biçiminden, ailesi üstündeki renkli karton şeritlerden okunur. */
function Body({ shape, color, opacity }: { shape: Shape; color: string; opacity: number }) {
  const foam = <Card opacity={opacity} />;
  const tint = <Card color={color} opacity={opacity} />;
  const solid = opacity === 1;
  switch (shape) {
    case "client":
      return (
        <group>
          <mesh position={[0, 0.06, 0.2]} castShadow={solid}>
            <boxGeometry args={[1.2, 0.12, 0.62]} />
            {foam}
          </mesh>
          <mesh position={[0, 0.52, -0.16]} rotation={[-0.2, 0, 0]} castShadow={solid}>
            <boxGeometry args={[1.2, 0.82, 0.1]} />
            {foam}
          </mesh>
          <mesh position={[0, 0.53, -0.1]} rotation={[-0.2, 0, 0]}>
            <boxGeometry args={[1.02, 0.62, 0.02]} />
            {tint}
          </mesh>
        </group>
      );
    case "globe":
      // Birbirine geçen kesitlerden küre: kartondan küre böyle yapılır.
      return (
        <group>
          <mesh position={[0, 0.1, 0]} castShadow={solid}>
            <boxGeometry args={[0.7, 0.2, 0.7]} />
            {foam}
          </mesh>
          {[0, Math.PI / 2].map((y) => (
            <mesh key={y} position={[0, 0.72, 0]} rotation={[Math.PI / 2, 0, y]} castShadow={solid}>
              <cylinderGeometry args={[0.56, 0.56, 0.09, 36]} />
              {foam}
            </mesh>
          ))}
          <mesh position={[0, 0.72, 0]} castShadow={solid}>
            <cylinderGeometry args={[0.62, 0.62, 0.09, 36]} />
            {tint}
          </mesh>
        </group>
      );
    case "router":
      return (
        <group>
          <mesh position={[0, 0.24, 0]} castShadow={solid}>
            <boxGeometry args={[1.6, 0.48, 0.95]} />
            {foam}
          </mesh>
          {[-0.5, 0, 0.5].map((x) => (
            <mesh key={x} position={[x, 0.62, 0]} castShadow={solid}>
              <boxGeometry args={[0.16, 0.3, 0.95]} />
              {tint}
            </mesh>
          ))}
        </group>
      );
    case "rack":
      return (
        <group>
          <mesh position={[0, 0.66, 0]} castShadow={solid}>
            <boxGeometry args={[0.95, 1.32, 0.9]} />
            {foam}
          </mesh>
          {[0.26, 0.58, 0.9].map((y) => (
            <mesh key={y} position={[0, y, 0.46]}>
              <boxGeometry args={[0.76, 0.17, 0.04]} />
              {tint}
            </mesh>
          ))}
          <mesh position={[0, 1.36, 0]} castShadow={solid}>
            <boxGeometry args={[0.95, 0.09, 0.9]} />
            {tint}
          </mesh>
        </group>
      );
    case "disks":
      return (
        <group>
          {[0.12, 0.36, 0.6, 0.84].map((y, i) => (
            <mesh key={y} position={[0, y, 0]} castShadow={solid}>
              <cylinderGeometry args={[i % 2 ? 0.6 : 0.52, i % 2 ? 0.6 : 0.52, 0.24, 36]} />
              {i % 2 ? tint : foam}
            </mesh>
          ))}
        </group>
      );
    case "cylinder":
      return (
        <group>
          <mesh position={[0, 0.5, 0]} castShadow={solid}>
            <cylinderGeometry args={[0.58, 0.58, 1, 36]} />
            {foam}
          </mesh>
          <mesh position={[0, 0.5, 0]}>
            <cylinderGeometry args={[0.6, 0.6, 0.16, 36]} />
            {tint}
          </mesh>
          <mesh position={[0, 1.06, 0]} castShadow={solid}>
            <cylinderGeometry args={[0.6, 0.6, 0.16, 36]} />
            {tint}
          </mesh>
        </group>
      );
    case "bin":
      return (
        <group>
          <mesh position={[0, 0.38, 0]} castShadow={solid}>
            <boxGeometry args={[1.15, 0.76, 0.95]} />
            {foam}
          </mesh>
          <mesh position={[0, 0.85, 0]} castShadow={solid}>
            <boxGeometry args={[1.27, 0.18, 1.07]} />
            {tint}
          </mesh>
        </group>
      );
    case "tank":
      return (
        <group>
          {[-0.5, 0.5].map((x) => (
            <mesh key={x} position={[x, 0.16, 0]} castShadow={solid}>
              <boxGeometry args={[0.16, 0.32, 0.8]} />
              {foam}
            </mesh>
          ))}
          <mesh position={[0, 0.62, 0]} rotation={[0, 0, Math.PI / 2]} castShadow={solid}>
            <cylinderGeometry args={[0.42, 0.42, 1.7, 32]} />
            {foam}
          </mesh>
          {[-0.5, 0, 0.5].map((x) => (
            <mesh key={x} position={[x, 0.62, 0]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.45, 0.45, 0.17, 32]} />
              {tint}
            </mesh>
          ))}
        </group>
      );
    case "pillar":
      return (
        <group>
          <mesh position={[0, 0.55, 0]} castShadow={solid}>
            <cylinderGeometry args={[0.5, 0.5, 1.1, 6]} />
            {foam}
          </mesh>
          <mesh position={[0, 1.18, 0]} castShadow={solid}>
            <cylinderGeometry args={[0.56, 0.56, 0.18, 6]} />
            {tint}
          </mesh>
        </group>
      );
    case "screen":
      return (
        <group>
          <mesh position={[0, 0.24, -0.1]} castShadow={solid}>
            <boxGeometry args={[0.4, 0.48, 0.12]} />
            {foam}
          </mesh>
          <mesh position={[0, 0.84, 0]} castShadow={solid}>
            <boxGeometry args={[1.4, 0.86, 0.12]} />
            {foam}
          </mesh>
          <mesh position={[0, 0.84, 0.07]}>
            <boxGeometry args={[1.2, 0.66, 0.02]} />
            {tint}
          </mesh>
        </group>
      );
    case "cloud":
      // Arka arkaya iki siluet: beyaz olan önde.
      return (
        <group position={[0, 0.5, 0]}>
          {[0.14, -0.14].map((z) =>
            (
              [
                [-0.42, -0.06, 0.38],
                [0.04, 0.08, 0.5],
                [0.48, -0.08, 0.36],
              ] as const
            ).map(([x, y, radius]) => (
              <mesh key={`${x}${z}`} position={[x + (z < 0 ? 0.08 : 0), y + (z < 0 ? 0.08 : 0), z]} rotation={[Math.PI / 2, 0, 0]} castShadow={solid}>
                <cylinderGeometry args={[radius, radius, 0.16, 32]} />
                {z < 0 ? tint : foam}
              </mesh>
            )),
          )}
        </group>
      );
  }
}

function Machine({
  node,
  at,
  selected,
  inFocus,
  dim,
  onSelect,
}: {
  node: SdNode;
  at: P;
  selected: boolean;
  inFocus: boolean;
  dim: boolean;
  onSelect: (id: string | null) => void;
}) {
  const g = useRef<THREE.Group>(null);
  const m = kindMeta[node.kind];
  const reps = Math.min(3, node.replicas ?? 1);
  const offsets = reps === 1 ? [0] : reps === 2 ? [-0.32, 0.32] : [-0.5, 0, 0.5];
  const scale = reps === 1 ? 1 : reps === 2 ? 0.72 : 0.58;
  const logo = node.tools.map((t) => [t, sdLogos[t]] as const).find(([, l]) => l);
  const tex = useMemo(() => (logo ? logoTexture(logo[0], logo[1]!) : null), [logo]);

  useFrame((_, dt) => {
    if (!g.current) return;
    const lift = selected ? 0.22 : inFocus ? 0.08 : 0;
    g.current.position.y = THREE.MathUtils.damp(g.current.position.y, lift, 9, dt);
  });

  const handlers = {
    onClick: (e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation();
      if (e.delta > 6) return;
      onSelect(selected ? null : nodeSel(node.id));
    },
    onPointerOver: (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation();
      document.body.style.cursor = "pointer";
    },
    onPointerOut: () => (document.body.style.cursor = ""),
  };

  return (
    <group position={[at.x, 0, at.z]}>
      {/* Kaide; seçilince altından sarı karton çıkar */}
      <mesh position={[0, 0.06, 0]} {...handlers}>
        <boxGeometry args={[HALF * 2, 0.12, HALF_Z * 2]} />
        <Card opacity={dim ? 0.35 : 1} />
      </mesh>
      {selected && (
        <mesh position={[0, 0.03, 0]}>
          <boxGeometry args={[HALF * 2 + 0.36, 0.06, HALF_Z * 2 + 0.36]} />
          <meshBasicMaterial color={mat.cutter} />
        </mesh>
      )}
      <group ref={g} {...handlers}>
        {offsets.map((x, i) => (
          <group key={i} position={[x, 0.12, reps > 1 ? (i - (reps - 1) / 2) * -0.12 : 0]} scale={scale}>
            <Body shape={m.shape} color={m.color} opacity={dim ? 0.35 : 1} />
          </group>
        ))}
        {tex && (
          <sprite position={[0, 2.05 * (reps > 1 ? 0.8 : 1), 0]} scale={[0.56, 0.56, 0.56]}>
            <spriteMaterial map={tex} transparent opacity={dim ? 0.35 : 1} depthWrite={false} />
          </sprite>
        )}
      </group>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Bağlantılar                                                          */
/* ------------------------------------------------------------------ */

function pathOf(a: P, b: P): THREE.Vector3[] {
  const y = 0.03;
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  if (Math.abs(dx) * 0.7 >= Math.abs(dz) || Math.abs(dz) < 0.01) {
    const sx = a.x + Math.sign(dx || 1) * HALF;
    const ex = b.x - Math.sign(dx || 1) * HALF;
    const mx = (sx + ex) / 2;
    return [new THREE.Vector3(sx, y, a.z), new THREE.Vector3(mx, y, a.z), new THREE.Vector3(mx, y, b.z), new THREE.Vector3(ex, y, b.z)];
  }
  const sz = a.z + Math.sign(dz) * HALF_Z;
  const ez = b.z - Math.sign(dz) * HALF_Z;
  const mz = (sz + ez) / 2;
  return [new THREE.Vector3(a.x, y, sz), new THREE.Vector3(a.x, y, mz), new THREE.Vector3(b.x, y, mz), new THREE.Vector3(b.x, y, ez)];
}

/** Bağlantının karton şeridinin eni ve üstündeki çizginin yüksekliği. */
const STRIP = 0.32;
const LINE_Y = 0.065;

/** 2D'deki kesik desenin (px) mattaki karşılığı. */
const DASH_UNIT = 0.045;

/** Yolu düz parçalara, kesik desen varsa çizgiciklere böler. */
function dashesOf(pts: THREE.Vector3[], dash?: string) {
  const pattern = dash?.split(" ").map((x) => Number(x) * DASH_UNIT);
  return pts.slice(1).flatMap((to, i) => {
    const from = pts[i];
    const total = from.distanceTo(to);
    const yaw = Math.atan2(to.x - from.x, to.z - from.z);
    const piece = (a: number, b: number) => ({ mid: from.clone().lerp(to, (a + b) / 2 / total), len: b - a, yaw });
    if (!pattern) return [piece(0, total)];
    const out: ReturnType<typeof piece>[] = [];
    for (let at = 0, k = 0; at < total; at += pattern[k % pattern.length], k++) if (k % 2 === 0) out.push(piece(at, Math.min(total, at + pattern[k % pattern.length])));
    return out;
  });
}

function Link({ edge, a, b, selected, dim, animated, onSelect }: { edge: SdEdge; a: P; b: P; selected: boolean; dim: boolean; animated: boolean; onSelect: (id: string | null) => void }) {
  const m = edgeMeta[edge.kind];
  const pts = useMemo(() => pathOf(a, b).filter((p, i, arr) => i === 0 || p.distanceTo(arr[i - 1]) > 0.001), [a, b]);
  const curve = useMemo(() => {
    const cp = new THREE.CurvePath<THREE.Vector3>();
    for (let i = 1; i < pts.length; i++) cp.add(new THREE.LineCurve3(pts[i - 1], pts[i]));
    return cp;
  }, [pts]);
  const len = useMemo(() => curve.getLength(), [curve]);
  const pick = useMemo(() => new THREE.TubeGeometry(curve, Math.max(8, pts.length * 6), 0.18, 6, false), [curve, pts]);
  const packets = useRef<THREE.Group>(null);
  const n = Math.max(1, Math.round(len / 1.6));
  const end = pts[pts.length - 1];
  const before = pts[pts.length - 2];
  const yaw = Math.atan2(end.x - before.x, end.z - before.z);
  const opacity = dim ? 0.25 : 1;
  const width = m.width * 0.036;
  const strips = useMemo(() => dashesOf(pts), [pts]);
  const dashes = useMemo(() => dashesOf(pts, m.dash), [pts, m.dash]);

  useFrame(({ clock }) => {
    if (!packets.current) return;
    const speed = edge.kind === "async" ? 0.45 : 0.7;
    packets.current.children.forEach((c, i) => {
      const t = animated ? (clock.elapsedTime * speed / len + i / n) % 1 : (i + 0.5) / n;
      c.position.copy(curve.getPointAt(t)).setY(0.15);
    });
  });

  return (
    <group>
      {strips.map((s, i) => (
        <group key={i} position={s.mid} rotation={[0, s.yaw, 0]}>
          <mesh>
            <boxGeometry args={[STRIP, 0.06, s.len + STRIP]} />
            <Card opacity={opacity} />
          </mesh>
          {selected && (
            <mesh position={[0, -0.02, 0]}>
              <boxGeometry args={[STRIP + 0.22, 0.03, s.len + STRIP + 0.22]} />
              <meshBasicMaterial color={mat.cutter} />
            </mesh>
          )}
        </group>
      ))}
      {dashes.map((s, i) => (
        <mesh key={i} position={[s.mid.x, LINE_Y, s.mid.z]} rotation={[0, s.yaw, 0]}>
          <boxGeometry args={[width, 0.01, s.len + (m.dash ? 0 : width)]} />
          <Ink color={m.color} opacity={opacity} />
        </mesh>
      ))}
      {/* Yön oku: karton üçgen, üstünde türün renginde küçüğü */}
      <group position={[end.x - Math.sin(yaw) * 0.16, end.y, end.z - Math.cos(yaw) * 0.16]} rotation={[0, yaw, 0]}>
        <mesh>
          <cylinderGeometry args={[0.36, 0.36, 0.065, 3]} />
          <Card opacity={opacity} />
        </mesh>
        <mesh position={[0, 0.04, 0]}>
          <cylinderGeometry args={[0.22, 0.22, 0.02, 3]} />
          <Ink color={m.color} opacity={opacity} />
        </mesh>
      </group>
      {/* Taşınan paketler / mesajlar */}
      <group ref={packets}>
        {Array.from({ length: n }, (_, i) =>
          edge.kind === "async" || edge.kind === "manage" ? (
            <mesh key={i}>
              <boxGeometry args={[0.16, 0.16, 0.16]} />
              <Card color={m.color} opacity={opacity} />
            </mesh>
          ) : (
            <mesh key={i}>
              <boxGeometry args={[0.24, 0.2, 0.24]} />
              <Card color={edge.kind === "sync" ? mat.foam : m.color} opacity={opacity} />
            </mesh>
          ),
        )}
      </group>
      <mesh
        geometry={pick}
        onClick={(e) => {
          e.stopPropagation();
          if (e.delta > 6) return;
          onSelect(selected ? null : edgeSel(edge));
        }}
        onPointerOver={() => (document.body.style.cursor = "pointer")}
        onPointerOut={() => (document.body.style.cursor = "")}
      >
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Kamera ve etiketler                                                  */
/* ------------------------------------------------------------------ */

type Anchor = { world: THREE.Vector3; el: HTMLElement | null; prio: number };

function Rig({ pos, focus, w, d, apiRef, anchors }: { pos: Map<string, P>; focus: Set<string>; w: number; d: number; apiRef: ViewApiRef; anchors: Map<string, Anchor> }) {
  const get = useThree((s) => s.get);
  const size = useThree((s) => s.size);
  const goal = useRef<THREE.Vector3 | null>(null);
  // Matın başlangıç açısından görünen eni ve boyu (kamera [14, 16, 18]); boya makinelerin yüksekliği de eklenir.
  const fitZoom = () => Math.max(8, 0.96 * Math.min(size.width / (0.79 * w + 0.61 * d), size.height / (0.35 * w + 0.45 * d + 1.6)));

  useEffect(() => {
    const cam = get().camera as THREE.OrthographicCamera;
    cam.zoom = fitZoom();
    cam.updateProjectionMatrix();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [w, d, size.width, size.height]);

  useEffect(() => {
    const zoom = (k: number) => {
      const c = get().camera as THREE.OrthographicCamera;
      c.zoom = THREE.MathUtils.clamp(c.zoom * k, 5, 400);
      c.updateProjectionMatrix();
    };
    apiRef.current = {
      zoomIn: () => zoom(1.25),
      zoomOut: () => zoom(1 / 1.25),
      fit: () => {
        goal.current = new THREE.Vector3(0, 0, 0);
        const c = get().camera as THREE.OrthographicCamera;
        c.zoom = fitZoom();
        c.updateProjectionMatrix();
      },
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [get, apiRef, w, d, size.width, size.height]);

  const key = [...focus].join("|");
  useEffect(() => {
    const pts = [...focus].map((id) => pos.get(id)).filter(Boolean) as P[];
    if (!pts.length) return;
    goal.current = new THREE.Vector3(pts.reduce((s, p) => s + p.x, 0) / pts.length, 0, pts.reduce((s, p) => s + p.z, 0) / pts.length);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, pos]);

  const v = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera, size: sz }, dt) => {
    const controls = get().controls as unknown as { target: THREE.Vector3; update: () => void } | null;
    if (goal.current && controls) {
      const delta = goal.current.clone().sub(controls.target);
      if (delta.length() < 0.01) goal.current = null;
      else {
        const step = delta.multiplyScalar(1 - Math.exp(-6 * dt));
        controls.target.add(step);
        camera.position.add(step);
        controls.update();
      }
    }
    // Etiketleri yansıt; üst üste binenlerden önceliği düşük olan gizlenir.
    const items: { el: HTMLElement; prio: number; r: [number, number, number, number] }[] = [];
    anchors.forEach((a) => {
      if (!a.el) return;
      v.copy(a.world).project(camera);
      const x = ((v.x + 1) / 2) * sz.width;
      const y = ((1 - v.y) / 2) * sz.height;
      a.el.style.transform = `translate(${x}px, ${y}px)`;
      const on = v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1;
      const c = a.el.firstElementChild as HTMLElement | null;
      const w0 = c?.offsetWidth ?? 80;
      const h0 = c?.offsetHeight ?? 20;
      if (!on) {
        a.el.dataset.hide = "1";
        return;
      }
      items.push({ el: a.el, prio: a.prio + (a.el.contains(document.activeElement) ? 10 : 0), r: [x - w0 / 2, y + 4, w0, h0] });
    });
    items.sort((p, q) => q.prio - p.prio);
    const placed: [number, number, number, number][] = [];
    for (const it of items) {
      const [x, y, w0, h0] = it.r;
      const hit = placed.some(([px, py, pw, ph]) => x < px + pw && x + w0 > px && y < py + ph && y + h0 > py);
      if (hit && it.prio < 10) it.el.dataset.hide = "1";
      else {
        delete it.el.dataset.hide;
        placed.push(it.r);
      }
    }
  });
  return null;
}

/* ------------------------------------------------------------------ */
/* Sahne                                                                */
/* ------------------------------------------------------------------ */

export default function SdScene3D({
  design,
  tools,
  selected,
  focus,
  animated,
  onSelect,
  apiRef,
}: {
  design: SdDraft;
  tools: Record<string, SdTool>;
  selected: string | null;
  focus: Set<string>;
  animated: boolean;
  onSelect: (id: string | null) => void;
  apiRef: ViewApiRef;
}) {
  const t = useT();
  const { pos, w, d } = useCenter(design.nodes);
  const anchors = useMemo(() => {
    const m = new Map<string, Anchor>();
    design.nodes.forEach((n) => {
      const p = pos.get(n.id)!;
      m.set(n.id, { world: new THREE.Vector3(p.x, 0, p.z + HALF_Z + 0.1), el: null, prio: 1 });
    });
    return m;
  }, [design.nodes, pos]);
  anchors.forEach((a, id) => (a.prio = selected === nodeSel(id) ? 4 : focus.has(id) ? 2 : 1));
  const bind = (id: string) => (el: HTMLElement | null) => {
    const a = anchors.get(id);
    if (a) a.el = el;
  };
  const byId = new Map(design.nodes.map((n) => [n.id, n]));
  const surface = useMemo(() => matTexture(w, d), [w, d]);
  useEffect(() => () => surface.dispose(), [surface]);
  const reach = Math.max(w, d) * 0.75;

  return (
    <div
      className="relative h-full w-full"
      role="application"
      aria-roledescription={t("3D sistem tasarımı sahnesi")}
      aria-label={t("Sürükleyerek döndür, orta tuş basılı sürükleyerek kaydır, tekerlekle yakınlaştır. Tab ile bileşen etiketlerine geçip Enter ile seçebilirsiniz; Esc seçimi kaldırır.")}
      onKeyDown={(e) => e.key === "Escape" && onSelect(null)}
    >
      <Canvas flat shadows="basic" dpr={[1, 2]} gl={{ antialias: true, alpha: true }} onPointerMissed={(e) => e.type === "click" && onSelect(null)} fallback={<div className="grid h-full place-items-center px-6 text-center text-on-mat-muted">{t("Tarayıcınız WebGL desteklemiyor; 2D haritayı kullanın.")}</div>}>
        <OrthographicCamera makeDefault position={[14, 16, 18]} near={-200} far={400} zoom={40} />
        {/* Üst yüz beyaza yakın, ön yüz bir ton, sağ yüz iki ton koyu kalır; hiçbir yüz yanmaz. */}
        <ambientLight intensity={1.62} />
        <directionalLight
          position={[-10, 16, 8]}
          intensity={1.7}
          castShadow
          shadow-mapSize={[2048, 2048]}
          shadow-camera-left={-reach}
          shadow-camera-right={reach}
          shadow-camera-top={reach}
          shadow-camera-bottom={-reach}
          shadow-camera-far={60}
        />
        {/* Kesim matı: rengi sayfanınkiyle aynı kalsın diye ışık almaz, üstündeki gölge ayrı katmandır */}
        <mesh position={[0, -0.13, 0]}>
          <boxGeometry args={[w, 0.24, d]} />
          <meshBasicMaterial color={mat.deep} />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[w, d]} />
          <meshBasicMaterial map={surface} />
        </mesh>
        <mesh position={[0, 0.005, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[w, d]} />
          <shadowMaterial color={mat.ink} opacity={0.4} />
        </mesh>
        {design.edges.map((e) => {
          const a = pos.get(e.from);
          const b = pos.get(e.to);
          if (!a || !b) return null;
          const sel = selected === edgeSel(e);
          return <Link key={edgeKey(e)} edge={e} a={a} b={b} selected={sel} dim={focus.size > 0 && !(focus.has(e.from) && focus.has(e.to))} animated={animated} onSelect={onSelect} />;
        })}
        {design.nodes.map((n) => (
          <Machine key={n.id} node={n} at={pos.get(n.id)!} selected={selected === nodeSel(n.id)} inFocus={focus.has(n.id)} dim={focus.size > 0 && !focus.has(n.id)} onSelect={onSelect} />
        ))}
        <OrbitControls makeDefault enableDamping dampingFactor={0.1} maxPolarAngle={1.35} mouseButtons={{ LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.PAN }} screenSpacePanning={false} />
        <Rig pos={pos} focus={focus} w={w} d={d} apiRef={apiRef} anchors={anchors} />
      </Canvas>

      {/* Etiketler: klavyeyle erişilebilir düğmeler (3D nesnelere eşdeğer erişim) */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-label={t("Bileşen etiketleri")}>
        {design.nodes.map((n) => {
          const sel = selected === nodeSel(n.id);
          const dim = focus.size > 0 && !focus.has(n.id);
          const m = kindMeta[n.kind];
          return (
            <div key={n.id} ref={bind(n.id)} className="absolute left-0 top-0 data-[hide]:invisible" data-hide="1">
              <button
                type="button"
                onClick={() => onSelect(sel ? null : nodeSel(n.id))}
                aria-pressed={sel}
                aria-label={`${t(m.label)}: ${n.label}${n.tools.length ? ` — ${n.tools.map((id) => tools[id]?.name ?? id).join(", ")}` : ""}`}
                className={`pointer-events-auto flex -translate-x-1/2 items-center gap-1.5 foam-tag py-0.5 pr-1.5 pl-0.5 text-xs font-semibold whitespace-nowrap ${sel ? "outline-3 outline-offset-1 outline-cutter" : ""} ${dim ? "opacity-50" : ""}`}
              >
                <KindMark kind={n.kind} size={17} />
                {n.label}
              </button>
            </div>
          );
        })}
      </div>
      <p className="pointer-events-none absolute bottom-0 left-0 max-w-full rounded-cut bg-mat-deep px-3 py-1 text-xs text-on-mat-muted">
        {t("Tasarım görselleştirmesi — çalışan bir sistemi ya da ölçülmüş trafiği göstermez.")}
        {byId.size === 0 && <> {t("Henüz bileşen yok.")}</>}
      </p>
    </div>
  );
}
