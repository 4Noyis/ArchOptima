"use client";

/**
 * Fabrika otomasyonu görünümü: aşamalar istasyon, araçlar istasyonun üstündeki makineler,
 * hat içi akışlar yönü okunan konveyörler, kontrol/telemetri bağlantıları kesik sinyal hatlarıdır.
 *
 * Bütün geometri Three.js ilkelleriyle burada üretilir; harici 3D asset indirilmez.
 * Bu bir öneri görselleştirmesidir: hiçbir öğe çalışan ya da doğrulanmış bir hattı temsil etmez.
 * Dekorasyon (`deco`) yalnızca biçimdir; seçim ve anlam taşıyan öğeler (istasyon, makine,
 * konveyör, yön okları) dekorasyon kapalıyken de çizilir.
 */
import { Edges, Line } from "@react-three/drei";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { GraphEdge } from "@/lib/engine/types";
import { edgeKindColor, kindColor, palette } from "@/lib/theme";
import type { SimState } from "../diagram/parts";
import type { Placed } from "./Topology3D";

export const FLOOR_Y = 0.035;
/** İstasyon kaidesinin yüksekliği. */
const PLINTH = 0.1;
const BELT_W = 0.26;
const BELT_H = 0.05;

const mix = (a: string, b: string, t: number) => `#${new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString()}`;
const concrete = mix(palette.card, palette.ink, 0.1);
const steel = mix(palette.card, palette.ink, 0.32);

type Mat = THREE.MeshLambertMaterial | THREE.MeshBasicMaterial;

/** Konveyör gibi taşınan (solid) bağlantılar; sync/monitor kontrol sinyalidir. */
export const isConveyor = (k: GraphEdge["kind"]) => k === "flow" || k === "commit" || k === "promote";

/* ------------------------------------------------------------------ */
/* İstasyon (aşama / bölge)                                             */
/* ------------------------------------------------------------------ */

export function Station({
  p,
  sim,
  hovered,
  selected,
  inContext,
  focused,
  selectedTool,
  deco,
  onHover,
  onSelect,
  onToolHover,
  toolWorld,
}: {
  p: Placed;
  sim: SimState;
  hovered: boolean;
  selected: boolean;
  inContext: boolean;
  /** Klavye odağı bu istasyonun etiketinde. */
  focused: boolean;
  selectedTool: string | null;
  deco: boolean;
  onHover: (id: string | null) => void;
  onSelect: (id: string | null) => void;
  onToolHover: (id: string | null, world?: THREE.Vector3) => void;
  toolWorld: Map<string, THREE.Vector3>;
}) {
  const group = useRef<THREE.Group>(null);
  const mats = useRef<(Mat | null)[]>([]);
  const { node, shape } = p;
  const color = kindColor[node.kind];
  const side = useMemo(() => mix(palette.card, color, 0.5), [color]);
  const edge = useMemo(() => mix(color, palette.ink, 0.35), [color]);
  const { f, h } = shape;
  const bodyH = h - PLINTH;
  const isGate = node.kind === "gate" || !!node.gate;

  useFrame(({ clock }, dt) => {
    if (!group.current) return;
    const lift = sim === "active" ? 0.4 : selected ? 0.18 : inContext ? 0.08 : hovered ? 0.1 : 0;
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
      onSelect(selected ? null : `zone:${node.id}`);
    },
  };

  const setMat = (i: number) => (m: Mat | null) => {
    mats.current[i] = m;
  };
  const sideMat = (i: number) => (
    <meshLambertMaterial key={i} ref={setMat(i)} attach={`material-${i}`} color={side} emissive={color} emissiveIntensity={0} transparent />
  );
  const topMat = (i: number) => <meshBasicMaterial key={i} ref={setMat(i)} attach={`material-${i}`} map={p.tex} transparent toneMapped={false} />;
  const ring = selected || inContext || focused;

  return (
    <group position={[p.x, 0, p.z]}>
      {ring && (
        <mesh rotation-x={-Math.PI / 2} position-y={0.012}>
          <ringGeometry args={[f * 0.8, f * 0.8 + (selected ? 0.09 : 0.05), 64]} />
          <meshBasicMaterial
            color={focused && !selected ? palette.ink : palette.clay}
            toneMapped={false}
            transparent
            opacity={selected || focused ? 1 : 0.55}
          />
        </mesh>
      )}
      <group ref={group}>
        {/* Kaide: istasyonun zemine oturduğu beton blok. */}
        <mesh position-y={PLINTH / 2} {...handlers}>
          <boxGeometry args={[f * 1.16, PLINTH, f * 1.16]} />
          <meshLambertMaterial color={concrete} />
          <Edges color={steel} threshold={15} />
        </mesh>

        {shape.kind === "box" ? (
          <mesh position-y={PLINTH + bodyH / 2} {...handlers}>
            <boxGeometry args={[f, bodyH, f]} />
            {[0, 1, 3, 4, 5].map(sideMat)}
            {topMat(2)}
            <Edges color={edge} threshold={15} />
          </mesh>
        ) : (
          <mesh position-y={PLINTH + bodyH / 2} {...handlers}>
            <cylinderGeometry args={[f / 2, f / 2, bodyH, 48]} />
            {[0, 2].map(sideMat)}
            {topMat(1)}
            <Edges color={edge} threshold={20} />
          </mesh>
        )}

        {deco && <StationDeco kind={node.kind} gate={isGate} f={f} h={h} bodyH={bodyH} cylinder={shape.kind === "cylinder"} color={color} />}
        {!deco && isGate && <GateFrame f={f} h={h} color={kindColor.gate} slim />}

        <Machines p={p} selectedTool={selectedTool} onSelect={onSelect} onHover={onToolHover} toolWorld={toolWorld} />
      </group>
    </group>
  );
}

/** Kapı aşamaları: konveyörün geçtiği portal çerçeve (anlamı taşıdığı için sade modda da çizilir). */
function GateFrame({ f, h, color, slim }: { f: number; h: number; color: string; slim?: boolean }) {
  const post = slim ? 0.045 : 0.07;
  const top = h + 0.32;
  const x = f / 2 + 0.12;
  const c = mix(color, palette.ink, 0.15);
  return (
    <group>
      {[-x, x].map((px) => (
        <mesh key={px} position={[px, top / 2, 0]}>
          <boxGeometry args={[post, top, post]} />
          <meshLambertMaterial color={c} />
        </mesh>
      ))}
      <mesh position={[0, top, 0]}>
        <boxGeometry args={[x * 2 + post, post * 1.4, post]} />
        <meshLambertMaterial color={c} />
      </mesh>
      {!slim && (
        // Uyarı şeridi: portal üst kirişinde dönüşümlü bant.
        <group position={[0, top - post * 1.6, post / 2 + 0.002]}>
          {Array.from({ length: 6 }).map((_, i) => (
            <mesh key={i} position={[-x + (i + 0.5) * ((x * 2) / 6), 0, 0]}>
              <planeGeometry args={[(x * 2) / 6, post * 0.9]} />
              <meshBasicMaterial color={i % 2 ? palette.ink : color} toneMapped={false} />
            </mesh>
          ))}
        </group>
      )}
    </group>
  );
}

/** Türüne göre küçük endüstriyel ayrıntılar; seçim almaz (raycast kapalı). */
function StationDeco({
  kind,
  gate,
  f,
  h,
  bodyH,
  cylinder,
  color,
}: {
  kind: Placed["node"]["kind"];
  gate: boolean;
  f: number;
  h: number;
  bodyH: number;
  cylinder: boolean;
  color: string;
}) {
  const noRay = () => null;
  const dark = mix(color, palette.ink, 0.55);
  return (
    <group raycast={noRay}>
      {gate && <GateFrame f={f} h={h} color={kindColor.gate} />}

      {cylinder &&
        // Depo silosu: çember bantlar.
        [0.35, 0.72].map((k) => (
          <mesh key={k} position-y={PLINTH + bodyH * k} rotation-x={Math.PI / 2} raycast={noRay}>
            <torusGeometry args={[f / 2 + 0.008, 0.018, 8, 48]} />
            <meshLambertMaterial color={steel} />
          </mesh>
        ))}

      {kind === "env" && (
        // Ortam: hangar kapısı (ön yüz) ve çatı saçağı.
        <>
          <mesh position={[0, PLINTH + bodyH * 0.3, f / 2 + 0.006]} raycast={noRay}>
            <planeGeometry args={[f * 0.46, bodyH * 0.6]} />
            <meshLambertMaterial color={dark} />
          </mesh>
          {Array.from({ length: 4 }).map((_, i) => (
            <mesh key={i} position={[0, PLINTH + bodyH * (0.08 + i * 0.13), f / 2 + 0.008]} raycast={noRay}>
              <planeGeometry args={[f * 0.46, 0.012]} />
              <meshBasicMaterial color={mix(dark, palette.card, 0.35)} toneMapped={false} />
            </mesh>
          ))}
          <mesh position-y={h + 0.015} raycast={noRay}>
            <boxGeometry args={[f * 1.06, 0.03, f * 1.06]} />
            <meshLambertMaterial color={mix(color, palette.ink, 0.25)} transparent opacity={0.6} />
          </mesh>
        </>
      )}

      {!cylinder && kind !== "env" && (
        // Kontrol paneli: istasyonun ön-sağ köşesinde eğik konsol ve ekran.
        <group position={[f / 2 + 0.07, PLINTH + 0.13, f * 0.22]} rotation-z={-0.35}>
          <mesh raycast={noRay}>
            <boxGeometry args={[0.07, 0.2, 0.22]} />
            <meshLambertMaterial color={steel} />
          </mesh>
          <mesh position={[0.037, 0.02, 0]} rotation-y={Math.PI / 2} raycast={noRay}>
            <planeGeometry args={[0.16, 0.1]} />
            <meshBasicMaterial color={mix(color, palette.card, 0.25)} toneMapped={false} />
          </mesh>
        </group>
      )}

      {kind === "operate" && (
        // İşletim: izleme anteni.
        <group position={[-f / 2 + 0.1, h, -f / 2 + 0.1]}>
          <mesh position-y={0.22} raycast={noRay}>
            <cylinderGeometry args={[0.015, 0.015, 0.44, 8]} />
            <meshLambertMaterial color={steel} />
          </mesh>
          <mesh position-y={0.46} raycast={noRay}>
            <sphereGeometry args={[0.045, 12, 12]} />
            <meshBasicMaterial color={color} toneMapped={false} />
          </mesh>
        </group>
      )}
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Makineler (araçlar)                                                  */
/* ------------------------------------------------------------------ */

/** Araçlar: istasyonun üstünde duran makineler. Beyan: dolu gövde; öneri: yarı saydam, kil kenarlı. */
function Machines({
  p,
  selectedTool,
  onSelect,
  onHover,
  toolWorld,
}: {
  p: Placed;
  selectedTool: string | null;
  onSelect: (id: string | null) => void;
  onHover: (id: string | null, world?: THREE.Vector3) => void;
  toolWorld: Map<string, THREE.Vector3>;
}) {
  const n = p.tools.length;
  if (!n) return null;
  const cols = Math.min(n, 3);
  const rows = Math.ceil(n / cols);
  const cell = (p.shape.f * 0.9) / Math.max(cols, rows);
  const s = Math.min(0.4, cell - 0.06);
  const mh = 0.2;
  const top = p.shape.h;
  return (
    <>
      {p.tools.map((t, i) => {
        const c = i % cols;
        const rw = Math.floor(i / cols);
        const inRow = Math.min(cols, n - rw * cols);
        const x = (c - (inRow - 1) / 2) * cell;
        const z = (rw - (rows - 1) / 2) * cell;
        const isSel = selectedTool === t.id;
        const y = top + mh / 2 + (isSel ? 0.14 : 0);
        const world = new THREE.Vector3(p.x + x, y + mh / 2 + 0.05, p.z + z);
        toolWorld.set(t.id, world);
        const rec = t.status === "recommended";
        const body = rec ? palette.clayLight : palette.dune;
        return (
          <group key={t.id} position={[x, y, z]}>
            <mesh
              onPointerOver={(e) => {
                e.stopPropagation();
                onHover(t.id, world);
                document.body.style.cursor = "pointer";
              }}
              onPointerOut={() => {
                onHover(null);
                document.body.style.cursor = "";
              }}
              onClick={(e) => {
                e.stopPropagation();
                if (e.delta > 6) return;
                onSelect(isSel ? null : t.id);
              }}
            >
              <boxGeometry args={[s, mh, s]} />
              {[0, 1, 3, 4, 5].map((k) => (
                <meshLambertMaterial key={k} attach={`material-${k}`} color={body} transparent opacity={rec ? 0.6 : 1} />
              ))}
              <meshBasicMaterial attach="material-2" map={t.tex} transparent opacity={rec ? 0.85 : 1} toneMapped={false} />
              <Edges color={rec ? palette.clay : palette.ink} threshold={15} />
            </mesh>
            {isSel && (
              <mesh rotation-x={-Math.PI / 2} position-y={-mh / 2 + 0.004}>
                <ringGeometry args={[s * 0.72, s * 0.72 + 0.06, 40]} />
                <meshBasicMaterial color={palette.clayDeep} toneMapped={false} />
              </mesh>
            )}
          </group>
        );
      })}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Konveyörler ve sinyal hatları (bağlantılar)                          */
/* ------------------------------------------------------------------ */

type Seg = { a: THREE.Vector3; b: THREE.Vector3; len: number; mid: THREE.Vector3; yaw: number };

function segmentsOf(points: THREE.Vector3[]): Seg[] {
  const out: Seg[] = [];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const d = b.clone().sub(a);
    out.push({ a, b, len: d.length(), mid: a.clone().add(b).multiplyScalar(0.5), yaw: Math.atan2(d.x, d.z) });
  }
  return out;
}

/** Yön oku: konveyör yüzeyine yatık üçgen; ucu +z yönünü gösterir. */
const chevronGeo = (() => {
  const s = new THREE.Shape();
  s.moveTo(-0.08, -0.05);
  s.lineTo(0, 0.06);
  s.lineTo(0.08, -0.05);
  s.lineTo(0.05, -0.05);
  s.lineTo(0, 0.015);
  s.lineTo(-0.05, -0.05);
  s.closePath();
  const g = new THREE.ShapeGeometry(s);
  g.rotateX(-Math.PI / 2); // yatay; şeklin +y ucu → −z
  g.rotateY(Math.PI); // ucu +z'ye çevir
  return g;
})();

export function Conveyor({
  edge,
  points,
  animated,
  hot,
  dim,
  selected,
  deco,
  onSelect,
}: {
  edge: GraphEdge;
  points: THREE.Vector3[];
  animated: boolean;
  hot: boolean;
  dim: boolean;
  selected: boolean;
  deco: boolean;
  onSelect: (id: string | null) => void;
}) {
  const color = edgeKindColor[edge.kind];
  const belt = isConveyor(edge.kind);
  const segs = useMemo(() => segmentsOf(points), [points]);
  const path = useMemo(() => {
    const cp = new THREE.CurvePath<THREE.Vector3>();
    for (let i = 1; i < points.length; i++) cp.add(new THREE.LineCurve3(points[i - 1], points[i]));
    return cp;
  }, [points]);
  const length = useMemo(() => path.getLength(), [path]);
  // Seçim için görünmez, kalın bir boru: ince hatta tıklamak zor.
  const pick = useMemo(() => new THREE.TubeGeometry(path, Math.max(8, points.length * 6), belt ? 0.17 : 0.13, 6, false), [path, points, belt]);
  useEffect(() => () => pick.dispose(), [pick]);

  const opacity = dim ? 0.15 : hot ? 1 : 0.92;
  const beltColor = selected ? mix(palette.clay, palette.ink, 0.25) : mix(color, palette.ink, hot ? 0.25 : 0.45);
  const arrowGap = 0.5;
  const arrows = belt ? Math.max(1, Math.floor((length - 0.2) / arrowGap)) : 0;
  const chevRefs = useRef<(THREE.Mesh | null)[]>([]);
  const offset = useRef(0);
  const tmp = useMemo(() => new THREE.Vector3(), []);
  const tan = useMemo(() => new THREE.Vector3(), []);

  // Yön okları: Düz modda sabit, Canlı modda bant yönünde kayar (yön her iki modda da okunur).
  useFrame((_, dt) => {
    if (!belt) return;
    if (animated && !dim) offset.current = (offset.current + dt * 0.35) % arrowGap;
    chevRefs.current.forEach((m, i) => {
      if (!m) return;
      const dist = 0.15 + i * arrowGap + offset.current;
      const u = Math.min(0.999, dist / length);
      path.getPointAt(u, tmp);
      path.getTangentAt(u, tan);
      m.position.set(tmp.x, FLOOR_Y + BELT_H / 2 + 0.006, tmp.z);
      m.rotation.set(0, Math.atan2(tan.x, tan.z), 0);
    });
  });

  const click = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (e.delta > 6) return;
    onSelect(selected ? null : `flow:${edge.id}`);
  };

  const end = points[points.length - 1];
  const prev = points[points.length - 2];
  const endYaw = Math.atan2(end.x - prev.x, end.z - prev.z);
  const count = !animated || dim ? 0 : edge.kind === "flow" || edge.kind === "promote" ? 2 : 1;

  return (
    <group>
      <mesh
        geometry={pick}
        onClick={click}
        onPointerOver={(e) => {
          e.stopPropagation();
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => (document.body.style.cursor = "")}
      >
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>

      {selected && <Line points={points.map((p) => p.clone().setY(0.012))} color={palette.clay} lineWidth={14} transparent opacity={0.3} />}

      {belt ? (
        <>
          {segs.map((s, i) => (
            <group key={i} position={[s.mid.x, FLOOR_Y, s.mid.z]} rotation-y={s.yaw}>
              <mesh>
                <boxGeometry args={[BELT_W, BELT_H, s.len + BELT_W * 0.5]} />
                <meshLambertMaterial color={beltColor} transparent opacity={opacity} />
              </mesh>
              {deco &&
                [-1, 1].map((side) => (
                  <mesh key={side} position={[side * (BELT_W / 2 + 0.015), 0.02, 0]}>
                    <boxGeometry args={[0.03, BELT_H + 0.04, s.len + BELT_W * 0.5]} />
                    <meshLambertMaterial color={steel} transparent opacity={opacity} />
                  </mesh>
                ))}
            </group>
          ))}
          {Array.from({ length: arrows }).map((_, i) => (
            <mesh key={i} ref={(el) => void (chevRefs.current[i] = el)} geometry={chevronGeo}>
              <meshBasicMaterial color={mix(color, "#ffffff", 0.35)} transparent opacity={dim ? 0.2 : 1} toneMapped={false} side={THREE.DoubleSide} />
            </mesh>
          ))}
          {/* Bant sonu: hedef istasyona giriş oku. */}
          <mesh position={[end.x, FLOOR_Y + BELT_H / 2 + 0.008, end.z]} rotation-y={endYaw} scale={1.6} geometry={chevronGeo}>
            <meshBasicMaterial color={color} transparent opacity={opacity} toneMapped={false} side={THREE.DoubleSide} />
          </mesh>
        </>
      ) : (
        <>
          {/* Kontrol sinyali / telemetri: taşınan yük yok; zemin üstünde kesik hat. */}
          <Line
            points={points.map((p) => p.clone().setY(FLOOR_Y + 0.02))}
            color={color}
            lineWidth={selected ? 3.6 : 2}
            transparent
            opacity={opacity}
            dashed
            dashSize={0.1}
            gapSize={0.09}
          />
          <mesh position={[end.x, FLOOR_Y + 0.05, end.z]} rotation-y={endYaw} geometry={chevronGeo} scale={1.2}>
            <meshBasicMaterial color={color} transparent opacity={opacity} toneMapped={false} side={THREE.DoubleSide} />
          </mesh>
        </>
      )}
      {count > 0 && <Payloads path={path} color={color} count={count} hot={hot} box={belt} length={length} />}
    </group>
  );
}

/** Canlı modda bant üstünde taşınan kutular (konveyör) veya sinyal darbeleri. */
function Payloads({ path, color, count, hot, box, length }: { path: THREE.Curve<THREE.Vector3>; color: string; count: number; hot: boolean; box: boolean; length: number }) {
  const refs = useRef<(THREE.Mesh | null)[]>([]);
  const dur = (box ? 1.9 : 3) * Math.max(0.7, length / 2.5);
  const tmp = useMemo(() => new THREE.Vector3(), []);
  const tan = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ clock }) => {
    refs.current.forEach((m, i) => {
      if (!m) return;
      const t = (((clock.elapsedTime / dur + i / count) % 1) + 1) % 1;
      path.getPointAt(t, tmp);
      path.getTangentAt(t, tan);
      m.position.set(tmp.x, FLOOR_Y + (box ? BELT_H / 2 + 0.065 : 0.07), tmp.z);
      m.rotation.y = Math.atan2(tan.x, tan.z);
    });
  });
  const s = hot ? 0.15 : 0.12;
  return (
    <>
      {Array.from({ length: count }).map((_, i) => (
        <mesh key={i} ref={(el) => void (refs.current[i] = el)}>
          {box ? <boxGeometry args={[s, s, s]} /> : <sphereGeometry args={[0.06, 12, 12]} />}
          {box ? <meshLambertMaterial color={mix(color, palette.card, 0.2)} /> : <meshBasicMaterial color={color} toneMapped={false} />}
        </mesh>
      ))}
    </>
  );
}
