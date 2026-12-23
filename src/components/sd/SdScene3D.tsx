"use client";

/**
 * Sistem tasarımı 3D "fabrika" sahnesi. Bileşenler makine, bağlantılar yönü belli konveyör bantları
 * (istek/veri) ya da kesikli sinyal hatlarıdır (asenkron, replikasyon, yönetim).
 * Bu bir tasarım görselleştirmesidir: çalışan bir sistemi ya da ölçülmüş trafiği göstermez.
 */
import { ContactShadows, OrbitControls, OrthographicCamera } from "@react-three/drei";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { SdEdge, SdNode, SdTool } from "@/lib/schema";
import { readableHex, type Logo } from "@/lib/logos";
import { edgeKey, edgeMeta, edgeSel, kindMeta, nodeSel, type SdDraft, type Shape } from "@/lib/sd/model";
import { sdLogos } from "@/lib/sd/logos";
import { useT } from "@/i18n/context";
import { palette } from "@/lib/theme";
import type { ViewApiRef } from "@/components/diagram/viewApi";

const SX = 3.4;
const SZ = 2.3;
const HALF = 0.85;

type P = { x: number; z: number };

function useCenter(nodes: SdNode[]) {
  return useMemo(() => {
    if (!nodes.length) return { pos: new Map<string, P>(), w: 6, d: 6 };
    const xs = nodes.map((n) => n.at[0]);
    const zs = nodes.map((n) => n.at[1]);
    const cx = ((Math.min(...xs) + Math.max(...xs)) / 2) * SX;
    const cz = ((Math.min(...zs) + Math.max(...zs)) / 2) * SZ;
    const w = (Math.max(...xs) - Math.min(...xs)) * SX + 4;
    const d = (Math.max(...zs) - Math.min(...zs)) * SZ + 4;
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
  ctx.fillStyle = palette.card;
  ctx.strokeStyle = palette.line;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(s / 2, s / 2, s / 2 - 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  const color = readableHex(logo.hex);
  if (logo.kind === "icon") {
    ctx.save();
    ctx.translate(s * 0.22, s * 0.22);
    ctx.scale((s * 0.56) / 24, (s * 0.56) / 24);
    ctx.fillStyle = color;
    ctx.fill(new Path2D(logo.path));
    ctx.restore();
  } else {
    ctx.fillStyle = color;
    ctx.font = `700 ${logo.text.length > 2 ? 34 : 46}px system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(logo.text, s / 2, s / 2 + 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  texCache.set(id, t);
  return t;
}

/* ------------------------------------------------------------------ */
/* Makineler                                                            */
/* ------------------------------------------------------------------ */

type MatProps = { color: string; opacity: number; glow: number };
const Mat = ({ color, opacity, glow }: MatProps) => (
  <meshLambertMaterial color={color} transparent opacity={opacity} emissive={palette.clay} emissiveIntensity={glow} />
);

function Body({ shape, color, mat }: { shape: Shape; color: string; mat: Omit<MatProps, "color"> }) {
  const dark = useMemo(() => new THREE.Color(color).lerp(new THREE.Color(palette.ink), 0.35).getStyle(), [color]);
  const light = useMemo(() => new THREE.Color(color).lerp(new THREE.Color(palette.card), 0.55).getStyle(), [color]);
  switch (shape) {
    case "client":
      return (
        <group>
          <mesh position={[0, 0.06, 0.15]}>
            <boxGeometry args={[1.1, 0.08, 0.7]} />
            <Mat color={light} {...mat} />
          </mesh>
          <mesh position={[0, 0.45, -0.22]} rotation={[-0.25, 0, 0]}>
            <boxGeometry args={[1.1, 0.72, 0.07]} />
            <Mat color={color} {...mat} />
          </mesh>
        </group>
      );
    case "globe":
      return (
        <group>
          <mesh position={[0, 0.18, 0]}>
            <cylinderGeometry args={[0.18, 0.3, 0.36, 12]} />
            <Mat color={dark} {...mat} />
          </mesh>
          <mesh position={[0, 0.78, 0]}>
            <sphereGeometry args={[0.48, 20, 14]} />
            <Mat color={light} {...mat} />
          </mesh>
          <mesh position={[0, 0.78, 0]} rotation={[Math.PI / 2.4, 0, 0]}>
            <torusGeometry args={[0.6, 0.035, 8, 32]} />
            <Mat color={color} {...mat} />
          </mesh>
        </group>
      );
    case "router":
      return (
        <group>
          <mesh position={[0, 0.25, 0]}>
            <boxGeometry args={[1.5, 0.5, 0.95]} />
            <Mat color={color} {...mat} />
          </mesh>
          {[-0.45, 0, 0.45].map((x) => (
            <mesh key={x} position={[x, 0.62, 0]}>
              <boxGeometry args={[0.08, 0.26, 0.8]} />
              <Mat color={dark} {...mat} />
            </mesh>
          ))}
        </group>
      );
    case "rack":
      return (
        <group>
          <mesh position={[0, 0.65, 0]}>
            <boxGeometry args={[0.95, 1.3, 0.9]} />
            <Mat color={color} {...mat} />
          </mesh>
          {[0.3, 0.6, 0.9, 1.15].map((y) => (
            <mesh key={y} position={[0, y, 0.456]}>
              <boxGeometry args={[0.75, 0.06, 0.02]} />
              <Mat color={light} {...mat} />
            </mesh>
          ))}
        </group>
      );
    case "disks":
      return (
        <group>
          {[0.14, 0.44, 0.74].map((y) => (
            <mesh key={y} position={[0, y, 0]}>
              <cylinderGeometry args={[0.6, 0.6, 0.22, 28]} />
              <Mat color={y === 0.74 ? light : color} {...mat} />
            </mesh>
          ))}
        </group>
      );
    case "cylinder":
      return (
        <group>
          <mesh position={[0, 0.55, 0]}>
            <cylinderGeometry args={[0.58, 0.58, 1.1, 28]} />
            <Mat color={color} {...mat} />
          </mesh>
          {[0.38, 0.72].map((y) => (
            <mesh key={y} position={[0, y, 0]}>
              <cylinderGeometry args={[0.6, 0.6, 0.05, 28]} />
              <Mat color={light} {...mat} />
            </mesh>
          ))}
        </group>
      );
    case "bin":
      return (
        <group>
          <mesh position={[0, 0.4, 0]}>
            <boxGeometry args={[1.15, 0.8, 0.95]} />
            <Mat color={color} {...mat} />
          </mesh>
          <mesh position={[0, 0.86, 0]}>
            <boxGeometry args={[1.25, 0.12, 1.05]} />
            <Mat color={light} {...mat} />
          </mesh>
        </group>
      );
    case "tank":
      return (
        <group>
          {[-0.45, 0.45].map((x) => (
            <mesh key={x} position={[x, 0.14, 0]}>
              <boxGeometry args={[0.18, 0.28, 0.7]} />
              <Mat color={dark} {...mat} />
            </mesh>
          ))}
          <mesh position={[0, 0.62, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.42, 0.42, 1.55, 24]} />
            <Mat color={color} {...mat} />
          </mesh>
          {[-0.4, 0, 0.4].map((x) => (
            <mesh key={x} position={[x, 0.62, 0]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.44, 0.44, 0.05, 24]} />
              <Mat color={light} {...mat} />
            </mesh>
          ))}
        </group>
      );
    case "pillar":
      return (
        <group>
          <mesh position={[0, 0.6, 0]}>
            <cylinderGeometry args={[0.48, 0.52, 1.2, 6]} />
            <Mat color={color} {...mat} />
          </mesh>
          <mesh position={[0, 1.38, 0]}>
            <cylinderGeometry args={[0.025, 0.025, 0.4, 6]} />
            <Mat color={dark} {...mat} />
          </mesh>
          <mesh position={[0, 1.6, 0]}>
            <sphereGeometry args={[0.07, 10, 8]} />
            <Mat color={palette.clay} {...mat} />
          </mesh>
        </group>
      );
    case "screen":
      return (
        <group>
          <mesh position={[0, 0.3, 0]}>
            <boxGeometry args={[0.16, 0.6, 0.16]} />
            <Mat color={dark} {...mat} />
          </mesh>
          <mesh position={[0, 0.85, 0]}>
            <boxGeometry args={[1.3, 0.75, 0.1]} />
            <Mat color={color} {...mat} />
          </mesh>
          <mesh position={[0, 0.85, 0.056]}>
            <boxGeometry args={[1.15, 0.6, 0.01]} />
            <Mat color={light} {...mat} />
          </mesh>
        </group>
      );
    case "cloud":
      return (
        <group position={[0, 0.45, 0]}>
          {(
            [
              [-0.38, 0, 0, 0.36],
              [0.05, 0.12, 0, 0.46],
              [0.45, -0.02, 0, 0.32],
            ] as const
          ).map(([x, y, z, r]) => (
            <mesh key={x} position={[x, y, z]} scale={[1, 0.8, 0.9]}>
              <sphereGeometry args={[r, 18, 12]} />
              <Mat color={light} {...mat} />
            </mesh>
          ))}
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
  const mat = { opacity: dim ? 0.3 : 1, glow: selected ? 0.32 : 0 };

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
      {/* Taban plakası */}
      <mesh position={[0, 0.03, 0]} {...handlers}>
        <boxGeometry args={[HALF * 2, 0.06, HALF * 1.6]} />
        <meshLambertMaterial color={selected ? palette.clayLight : palette.sand} transparent opacity={dim ? 0.4 : 1} />
      </mesh>
      {selected && (
        <mesh position={[0, 0.07, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[1.05, 1.18, 40]} />
          <meshBasicMaterial color={palette.clay} />
        </mesh>
      )}
      <group ref={g} {...handlers}>
        {offsets.map((x, i) => (
          <group key={i} position={[x, 0.06, reps > 1 ? (i - (reps - 1) / 2) * -0.12 : 0]} scale={scale}>
            <Body shape={m.shape} color={m.color} mat={mat} />
          </group>
        ))}
        {tex && (
          <sprite position={[0, 1.95 * (reps > 1 ? 0.8 : 1), 0]} scale={[0.5, 0.5, 0.5]}>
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
  const y = 0.09;
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  if (Math.abs(dx) * 0.7 >= Math.abs(dz) || Math.abs(dz) < 0.01) {
    const sx = a.x + Math.sign(dx || 1) * HALF;
    const ex = b.x - Math.sign(dx || 1) * HALF;
    const mx = (sx + ex) / 2;
    return [new THREE.Vector3(sx, y, a.z), new THREE.Vector3(mx, y, a.z), new THREE.Vector3(mx, y, b.z), new THREE.Vector3(ex, y, b.z)];
  }
  const sz = a.z + Math.sign(dz) * HALF * 0.8;
  const ez = b.z - Math.sign(dz) * HALF * 0.8;
  const mz = (sz + ez) / 2;
  return [new THREE.Vector3(a.x, y, sz), new THREE.Vector3(a.x, y, mz), new THREE.Vector3(b.x, y, mz), new THREE.Vector3(b.x, y, ez)];
}

function Link({ edge, a, b, selected, dim, animated, onSelect }: { edge: SdEdge; a: P; b: P; selected: boolean; dim: boolean; animated: boolean; onSelect: (id: string | null) => void }) {
  const m = edgeMeta[edge.kind];
  const belt = !m.dashed;
  const pts = useMemo(() => pathOf(a, b).filter((p, i, arr) => i === 0 || p.distanceTo(arr[i - 1]) > 0.001), [a, b]);
  const curve = useMemo(() => {
    const cp = new THREE.CurvePath<THREE.Vector3>();
    for (let i = 1; i < pts.length; i++) cp.add(new THREE.LineCurve3(pts[i - 1], pts[i]));
    return cp;
  }, [pts]);
  const len = useMemo(() => curve.getLength(), [curve]);
  const segs = useMemo(
    () =>
      pts.slice(1).map((p, i) => {
        const q = pts[i];
        const mid = p.clone().add(q).multiplyScalar(0.5);
        return { mid, len: p.distanceTo(q), yaw: Math.atan2(p.x - q.x, p.z - q.z) };
      }),
    [pts],
  );
  const pick = useMemo(() => new THREE.TubeGeometry(curve, Math.max(8, pts.length * 6), 0.18, 6, false), [curve, pts]);
  const packets = useRef<THREE.Group>(null);
  const n = Math.max(1, Math.round(len / 1.6));
  const end = pts[pts.length - 1];
  const before = pts[pts.length - 2];
  const yaw = Math.atan2(end.x - before.x, end.z - before.z);
  const opacity = dim ? 0.22 : 1;
  const width = selected ? 0.3 : 0.2;

  useFrame(({ clock }) => {
    if (!packets.current) return;
    const speed = edge.kind === "async" ? 0.45 : 0.7;
    packets.current.children.forEach((c, i) => {
      const t = animated ? (clock.elapsedTime * speed / len + i / n) % 1 : (i + 0.5) / n;
      c.position.copy(curve.getPointAt(t));
    });
  });

  return (
    <group>
      {belt
        ? segs.map((s, i) => (
            <mesh key={i} position={s.mid} rotation={[0, s.yaw, 0]}>
              <boxGeometry args={[width, 0.05, s.len + width]} />
              <meshLambertMaterial color={m.color} transparent opacity={opacity * 0.85} />
            </mesh>
          ))
        : segs.flatMap((s, i) => {
            const dots = Math.max(1, Math.floor(s.len / 0.28));
            return Array.from({ length: dots }, (_, k) => {
              const q = pts[i].clone().lerp(pts[i + 1], (k + 0.5) / dots);
              return (
                <mesh key={`${i}-${k}`} position={q} rotation={[0, s.yaw, 0]}>
                  <boxGeometry args={[width * 0.6, 0.04, 0.14]} />
                  <meshLambertMaterial color={m.color} transparent opacity={opacity} />
                </mesh>
              );
            });
          })}
      {/* Yön oku */}
      <mesh position={[end.x, end.y + 0.03, end.z]} rotation={[Math.PI / 2, 0, -yaw]} scale={selected ? 1.3 : 1}>
        <coneGeometry args={[0.2, 0.42, 12]} />
        <meshLambertMaterial color={m.color} transparent opacity={opacity} />
      </mesh>
      {/* Taşınan paketler / mesajlar */}
      <group ref={packets}>
        {Array.from({ length: n }, (_, i) =>
          edge.kind === "async" || edge.kind === "manage" ? (
            <mesh key={i}>
              <sphereGeometry args={[0.09, 10, 8]} />
              <meshLambertMaterial color={m.color} transparent opacity={opacity} />
            </mesh>
          ) : (
            <mesh key={i} position={[0, 0.06, 0]}>
              <boxGeometry args={[0.16, 0.12, 0.16]} />
              <meshLambertMaterial color={palette.card} transparent opacity={opacity} />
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
  const fitZoom = () => Math.max(8, Math.min(size.width / (w * 1.35), size.height / (d * 1.25)));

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
      m.set(n.id, { world: new THREE.Vector3(p.x, 0, p.z + HALF * 0.9), el: null, prio: 1 });
    });
    return m;
  }, [design.nodes, pos]);
  anchors.forEach((a, id) => (a.prio = selected === nodeSel(id) ? 4 : focus.has(id) ? 2 : 1));
  const bind = (id: string) => (el: HTMLElement | null) => {
    const a = anchors.get(id);
    if (a) a.el = el;
  };
  const byId = new Map(design.nodes.map((n) => [n.id, n]));

  return (
    <div
      className="relative h-full w-full"
      role="application"
      aria-roledescription={t("3D sistem tasarımı sahnesi")}
      aria-label={t("Sürükleyerek döndür, orta tuş basılı sürükleyerek kaydır, tekerlekle yakınlaştır. Tab ile bileşen etiketlerine geçip Enter ile seçebilirsiniz; Esc seçimi kaldırır.")}
      onKeyDown={(e) => e.key === "Escape" && onSelect(null)}
    >
      <Canvas flat dpr={[1, 2]} gl={{ antialias: true, alpha: true }} onPointerMissed={(e) => e.type === "click" && onSelect(null)} fallback={<div className="grid h-full place-items-center text-sm text-muted">{t("Tarayıcınız WebGL desteklemiyor; 2D haritayı kullanın.")}</div>}>
        <OrthographicCamera makeDefault position={[14, 16, 18]} near={-200} far={400} zoom={40} />
        <ambientLight intensity={0.95} color="#fff6ea" />
        <directionalLight position={[4, 10, 7]} intensity={1.15} color="#fff1df" />
        <directionalLight position={[-6, 4, -3]} intensity={0.25} color="#f2d7c2" />
        {/* Fabrika zemini */}
        <mesh position={[0, -0.04, 0]} receiveShadow>
          <boxGeometry args={[w + 1, 0.08, d + 1]} />
          <meshLambertMaterial color={palette.dune} />
        </mesh>
        <mesh position={[0, 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[w + 0.6, d + 0.6]} />
          <meshLambertMaterial color={palette.paper} />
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
        <ContactShadows position={[0, 0.01, 0]} scale={[w + 4, d + 4]} opacity={0.25} blur={2.2} far={2} color="#5d3f2a" />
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
                className={`pointer-events-auto -translate-x-1/2 whitespace-nowrap rounded-md px-1.5 py-0.5 text-[11px] font-semibold shadow-paper ring-1 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${sel ? "bg-accent text-white ring-accent" : "bg-panel/95 text-text ring-line"} ${dim ? "opacity-50" : ""}`}
              >
                <span className="mr-1 inline-block h-2 w-2 rounded-full align-middle" style={{ background: m.color }} aria-hidden />
                {n.label}
              </button>
            </div>
          );
        })}
      </div>
      <p className="pointer-events-none absolute bottom-2 left-3 rounded bg-panel/85 px-2 py-0.5 text-[11px] text-muted">
        {t("Tasarım görselleştirmesi — çalışan bir sistemi ya da ölçülmüş trafiği göstermez.")}
        {byId.size === 0 && <> {t("Henüz bileşen yok.")}</>}
      </p>
    </div>
  );
}
