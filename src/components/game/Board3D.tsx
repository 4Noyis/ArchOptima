"use client";

/**
 * Oyunun 3B sahnesi: kesim matının üstünde karton parçalar, izometrik servis modelleri, karton şerit bağlantılar ve akan istekler.
 * Tahta, seçim, yük ve durum dili 2B görünümle aynıdır. Simülasyon görselleştirmesidir; ölçülmüş trafik değildir.
 */
import { Edges, OrbitControls, OrthographicCamera } from "@react-three/drei";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { useT } from "@/i18n/context";
import { readableHex, type Logo } from "@/lib/logos";
import { CELLS, hexAt, hexCenter, SPAN_X, SPAN_Y, type Pt } from "@/lib/game/hex";
import { mat } from "@/lib/theme";
import { SPECS, roleOf } from "@/lib/game/components";
import { canConnect, label, linkKey, shortLabel, SOURCE_ROLES, type Cell, type GNode, type Link } from "@/lib/game/board";
import { MODEL_HEIGHT, ROLE_COLOR } from "./isoModels";
import { placeLabels, SELECTED, type Size, type Tag } from "./labels";
import { SHEET, stripPath } from "./ruler";
import { badge, cellMark, disposeScene, matSheet, Model, packetMaterial } from "./scene3d";
import { PrebuiltMark, type BoardProps } from "./Prebuilt";
import { closeParts } from "./forecast";
import { COLOR, StatusIcon, type Tone } from "./StatusIcon";
import { hasLimit, idleState } from "./partStats";
import { GAME_LOGOS, heatLabel, LINK_KIND, linkKind, linkTraffic, packetCount, toneOf, type LinkKind, type ViewProps } from "./shared";
import styles from "./board3d.module.css";

/** Altıgenin kenarı (sahne birimi). */
const R = 1.95;
const CX = (SPAN_X / 2) * R;
const CZ = (SPAN_Y / 2) * R;
/** Modelin altındaki altıgen taban plakasının yarıçapı. */
const BASE = 1.42;
const PLATE = 0.26;
/** Model ölçeği. */
const SCALE = 1.25;
/** Zemin plakası matın kendisidir. */
const SW = SHEET.w * R;
const SD = SHEET.h * R;
const MAT_DEPTH = 0.4;
type P = { x: number; z: number };
function world(cell: Cell): P {
  const p = hexCenter(cell);
  return { x: p.x * R - CX, z: p.y * R - CZ };
}
const CENTERS = CELLS.map(hexCenter);

/**
 * Başlangıç bakışı: izometrik, üç yüz görünür. Dik ekranda tahta çevrilir ve akış yukarıdan aşağı iner;
 * uzun kenar ekranın boyuna geldiği için parçalar büyür, adları birbirine binmez.
 */
function viewOf(yaw: number, tilt: number) {
  const [sinY, cosY, sinT, cosT] = [Math.sin(yaw), Math.cos(yaw), Math.sin(tilt), Math.cos(tilt)];
  // Zemin plakasının ekrandaki sınırları; sığdırma ve ortalama bunlara göre. Altta plakanın kalınlığı, üstte model ve logo payı var.
  const halfH = ((SW / 2) * sinY + (SD / 2) * cosY) * sinT;
  const [top, bottom] = [halfH + 0.4, -halfH - 0.7];
  const y = (top + bottom) / 2 / cosT;
  return {
    yaw,
    /** Görünen en ve boy. */
    w: 2 * ((SW / 2) * cosY + (SD / 2) * sinY + 0.2),
    h: top - bottom,
    target: [0, y, 0] as [number, number, number],
    camera: [30 * cosT * sinY, y + 30 * sinT, 30 * cosT * cosY] as [number, number, number],
  };
}
const WIDE = viewOf(0.3, 0.7);
const TALL = viewOf(1.35, 0.9);
/** Modeller ve ışık bakışla birlikte döner: hangi bakışta olursa olsun aynı yüzler görünür. */
const turnOf = (v: typeof WIDE) => v.yaw - WIDE.yaw;
/** Dik bakışta sütunlar aşağı, satırlar sola ilerler; ok tuşları parçayı yine ekrandaki yönüne taşır. */
const TURNED: Record<string, string> = { ArrowDown: "ArrowRight", ArrowUp: "ArrowLeft", ArrowLeft: "ArrowDown", ArrowRight: "ArrowUp" };
const maxTurn = (v: typeof WIDE) => v.yaw + 0.8;
const LIGHT = { x: -3.5, y: 9, z: 4 };

const logoTexture = (id: string, logo: Logo) => badge(id, logo.kind === "icon" ? logo.path : undefined, logo.kind === "mono" ? logo.text : undefined, readableHex(logo.hex));

/** Zemine yatık doku katmanı. */
function Decal({ map, at, size, order = 1 }: { map: THREE.Texture; at: [number, number, number]; size: [number, number]; order?: number }) {
  return (
    <mesh position={at} rotation={[-Math.PI / 2, 0, 0]} renderOrder={order}>
      <planeGeometry args={size} />
      <meshBasicMaterial map={map} transparent depthWrite={false} />
    </mesh>
  );
}

/** Zemine yatık altıgen halka. */
function HexRing({ inner, outer, y, color, pulse = false }: { inner: number; outer: number; y: number; color: string; pulse?: boolean }) {
  const mat = useRef<THREE.MeshBasicMaterial>(null);
  useFrame(({ clock }) => {
    if (mat.current) mat.current.opacity = pulse ? 0.65 + Math.sin(clock.elapsedTime * 5) * 0.35 : 1;
  });
  return (
    <mesh position={[0, y, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={4}>
      <ringGeometry args={[inner, outer, 6, 1, Math.PI / 2]} />
      <meshBasicMaterial ref={mat} color={color} transparent depthWrite={false} />
    </mesh>
  );
}

function Machine({ node, turn, selected, tone, overload, dim, target, animated, onDown, onPort, onHover }: { node: GNode; /** Modelin dönüşü. */ turn: number; selected: boolean; tone: Tone; overload: boolean; dim: boolean; target: boolean | null; animated: boolean; onDown: (e: ThreeEvent<PointerEvent>) => void; /** Yalnız bağlantı başlatabilen parçalarda. */ onPort?: (e: ThreeEvent<PointerEvent>) => void; onHover: ViewProps["onHover"] }) {
  const g = useRef<THREE.Group>(null);
  const spec = SPECS[node.kind];
  const at = world(node.at);
  const logo = GAME_LOGOS[node.kind];
  const tex = useMemo(() => (logo ? logoTexture(node.kind, logo) : null), [logo, node.kind]);
  useFrame((_, dt) => {
    if (!g.current) return;
    const lift = selected ? 0.18 : 0;
    g.current.position.y = animated ? THREE.MathUtils.damp(g.current.position.y, lift, 10, dt) : lift;
  });
  return (
    <group position={[at.x, 0, at.z]}>
      {/* Karton plaka: yanı ve üstü ışıktan etkilenmez, 2B'deki iki renkle aynıdır */}
      <mesh position={[0, PLATE / 2, 0]} onPointerDown={onDown}>
        <cylinderGeometry args={[BASE, BASE, PLATE, 6]} />
        <meshBasicMaterial attach="material-0" color={mat.foamEdge} />
        <meshBasicMaterial attach="material-1" color={dim ? mat.foam2 : mat.foam} />
        <meshBasicMaterial attach="material-2" color={mat.foamEdge} />
      </mesh>
      {/* Taban halkası durumu gösterir; seçim ve hedef, matın üstündeki sarı çizgidir */}
      <HexRing inner={BASE - 0.2} outer={BASE - 0.07} y={PLATE + 0.006} color={COLOR[tone]} pulse={animated && overload} />
      {(selected || target) && <HexRing inner={BASE + 0.03} outer={BASE + (selected ? 0.26 : 0.14)} y={0.05} color={mat.cutter} />}
      <group
        ref={g}
        onPointerDown={onDown}
        onPointerOver={(e) => {
          e.stopPropagation();
          document.body.style.cursor = "pointer";
          onHover({ id: node.id, rect: { left: e.nativeEvent.clientX, top: e.nativeEvent.clientY - 24, width: 0, height: 48 } });
        }}
        onPointerOut={() => {
          document.body.style.cursor = "";
          onHover(null);
        }}
      >
        <group position={[0, PLATE, 0]} rotation={[0, turn, 0]} scale={SCALE}>
          <Model shape={spec.shape} color={ROLE_COLOR[spec.role]} led={COLOR[tone]} dim={dim} />
        </group>
        {tex && (
          <sprite position={[0, PLATE + MODEL_HEIGHT[spec.shape] * SCALE + 0.72, 0]} scale={[0.95, 0.95, 1]} renderOrder={8}>
            <spriteMaterial map={tex} transparent opacity={dim ? 0.55 : 1} depthWrite={false} />
          </sprite>
        )}
      </group>
      {/* Bağlama noktası: tutup başka bir parçaya sürüklenir */}
      {onPort && (
        <group position={[BASE * 0.87, PLATE + 0.1, -BASE / 2]} onPointerDown={onPort} onPointerOver={() => (document.body.style.cursor = "crosshair")} onPointerOut={() => (document.body.style.cursor = "")}>
          <mesh>
            <sphereGeometry args={[0.25, 20, 14]} />
            <meshBasicMaterial color={mat.foam} />
          </mesh>
          <mesh position={[0.06, 0.08, 0.12]}>
            <sphereGeometry args={[0.17, 20, 14]} />
            <meshBasicMaterial color={mat.petrol} />
          </mesh>
          <mesh visible={false}>
            <sphereGeometry args={[0.6, 8, 6]} />
          </mesh>
        </group>
      )}
    </group>
  );
}

/** Köşeleri yuvarlatıp eşit aralıklı noktalara böler. */
function smooth(pts: THREE.Vector3[]): THREE.Vector3[] {
  const path = new THREE.CurvePath<THREE.Vector3>();
  let from = pts[0];
  for (let i = 1; i < pts.length - 1; i++) {
    const c = pts[i];
    const r = Math.min(0.35, c.distanceTo(pts[i - 1]) / 2, c.distanceTo(pts[i + 1]) / 2);
    const enter = c.clone().add(pts[i - 1].clone().sub(c).setLength(r));
    const leave = c.clone().add(pts[i + 1].clone().sub(c).setLength(r));
    path.add(new THREE.LineCurve3(from, enter));
    path.add(new THREE.QuadraticBezierCurve3(enter, c, leave));
    from = leave;
  }
  path.add(new THREE.LineCurve3(from, pts[pts.length - 1]));
  return path.getSpacedPoints(Math.max(8, Math.round(path.getLength() / 0.2)));
}

/** Nokta dizisinden zemine yatık şerit. */
function ribbon(pts: THREE.Vector3[], width: number): THREE.BufferGeometry {
  const pos: number[] = [];
  const index: number[] = [];
  pts.forEach((p, i) => {
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(pts.length - 1, i + 1)];
    const side = new THREE.Vector3(-(next.z - prev.z), 0, next.x - prev.x).setLength(width / 2);
    pos.push(p.x + side.x, p.y, p.z + side.z, p.x - side.x, p.y, p.z - side.z);
    if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  return g;
}

/** Ok ucu: +z yönünü gösteren düz üçgen. */
function arrowHead(): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0.34, -0.32, 0, -0.24, 0, 0, -0.24, 0.32, 0, -0.24], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
}

function Flat({ geometry, color, opacity, order, position, yaw = 0, scale = 1 }: { geometry: THREE.BufferGeometry; color: string; opacity: number; order: number; position?: [number, number, number]; yaw?: number; scale?: number }) {
  return (
    <mesh geometry={geometry} position={position} rotation={[0, yaw, 0]} scale={scale} renderOrder={order}>
      <meshBasicMaterial color={color} transparent opacity={opacity} side={THREE.DoubleSide} depthWrite={false} />
    </mesh>
  );
}

function Stream({ path, kind, live, focus, speed, animated, count, overload }: { /** Tahta birimiyle yol noktaları. */ path: Pt[]; kind: LinkKind; live: boolean; focus: boolean; speed: number; animated: boolean; count: number; overload: number }) {
  const { color, shape } = LINK_KIND[kind];
  const width = focus ? 0.24 : 0.16;
  const key = path.map((p) => `${p.x.toFixed(3)},${p.y.toFixed(3)}`).join(";");
  const { curve, len, halo, casing, fill, end, yaw } = useMemo(() => {
    const pts = smooth(key.split(";").map((k) => k.split(",").map(Number)).map(([x, y]) => new THREE.Vector3(x * R - CX, 0.1, y * R - CZ)));
    const curve = new THREE.CurvePath<THREE.Vector3>();
    for (let i = 1; i < pts.length; i++) curve.add(new THREE.LineCurve3(pts[i - 1], pts[i]));
    const end = pts[pts.length - 1];
    const before = pts[pts.length - 2];
    return { curve, len: curve.getLength(), halo: ribbon(pts, width + 0.62), casing: ribbon(pts, width + 0.3), fill: ribbon(pts, width), end, yaw: Math.atan2(end.x - before.x, end.z - before.z) };
  }, [key, width]);
  const head = useMemo(() => arrowHead(), []);
  useEffect(
    () => () => {
      halo.dispose();
      casing.dispose();
      fill.dispose();
    },
    [halo, casing, fill],
  );
  useEffect(() => () => head.dispose(), [head]);
  const packets = useRef<THREE.Group>(null);
  const n = len < 1.5 ? Math.min(overload ? 2 : 1, count) : count; // kısa bağlantıda paketler oku örtmesin
  const red = Math.ceil(n * Math.min(0.6, overload));
  const opacity = live ? 1 : 0.4;
  const size = focus ? 1.2 : 1;
  /** Ok üçgeninin ucu merkezinden bu kadar ileridedir: uç plakanın kenarına değer. */
  const reach = 0.34 * size * 1.15;
  const tip = { x: end.x - Math.sin(yaw) * reach, z: end.z - Math.cos(yaw) * reach };
  useFrame(({ clock }) => {
    if (!packets.current) return;
    packets.current.children.forEach((c, i) => {
      const t = animated && live ? ((clock.elapsedTime * speed) / len + i / n) % 1 : (i + 0.5) / n;
      c.position.copy(curve.getPointAt(t));
      c.position.y = 0.24;
      c.visible = live;
    });
  });
  return (
    <group>
      {/* Karton şerit: altındaki koyu kopya kalınlığı, seçiliyken sarı çizgi çevresi */}
      {focus && <Flat geometry={halo} color={mat.cutter} opacity={opacity} order={2} position={[0, -0.09, 0]} />}
      <Flat geometry={casing} color={mat.foamEdge} opacity={opacity} order={3} position={[0, -0.08, 0]} />
      <Flat geometry={casing} color={mat.foam} opacity={opacity} order={4} position={[0, 0.02, 0]} />
      <Flat geometry={head} color={mat.foam} opacity={opacity} order={4} position={[tip.x, 0.122, tip.z]} yaw={yaw} scale={size * 1.55} />
      <Flat geometry={fill} color={color} opacity={opacity} order={5} position={[0, 0.025, 0]} />
      <Flat geometry={head} color={color} opacity={opacity} order={6} position={[tip.x, 0.128, tip.z]} yaw={yaw} scale={size * 1.15} />
      <group ref={packets}>
        {Array.from({ length: n }, (_, i) => {
          const drop = red > 0 && i % Math.max(1, Math.round(n / red)) === 0;
          return <sprite key={i} material={packetMaterial(shape, color, drop)} scale={drop ? [0.6, 0.6, 1] : [0.5, 0.5, 1]} renderOrder={7} />;
        })}
      </group>
    </group>
  );
}

type Anchor = { world: THREE.Vector3; el: HTMLElement | null; prio: number };
type Controls = { target: THREE.Vector3; update: () => void; enabled: boolean; maxAzimuthAngle: number };

/** Etiketin üç boydaki eni. Yazısı ya da yazı tipi değişmedikçe yeniden ölçülmez. */
const measured = new WeakMap<HTMLElement, { key: string; w: Tag["w"]; h: number }>();
function measure(el: HTMLElement) {
  const key = `${el.textContent}/${document.fonts.status}/${window.innerWidth <= 600}`;
  const old = measured.get(el);
  if (old?.key === key) return old;
  const now = el.dataset.size;
  const at = (size: Size) => {
    el.dataset.size = size;
    return el.offsetWidth;
  };
  const m = { key, w: { mark: at("mark"), name: at("name"), full: at("full") }, h: el.offsetHeight };
  el.dataset.size = now;
  measured.set(el, m);
  return m;
}

function Rig({ apiRef, resolverRef, anchors, controls, onTall }: { apiRef: ViewProps["apiRef"]; resolverRef: ViewProps["resolverRef"]; anchors: Map<string, Anchor>; controls: React.RefObject<Controls | null>; onTall: (tall: boolean) => void }) {
  const get = useThree((s) => s.get);
  const size = useThree((s) => s.size);
  const tall = size.height > size.width * 1.1;
  const view = tall ? TALL : WIDE;
  const fitZoom = () => Math.max(8, Math.min(size.width / view.w, size.height / view.h) * 0.97);
  const placed = useRef<typeof WIDE | null>(null);
  useLayoutEffect(() => onTall(tall), [tall, onTall]);
  useEffect(() => {
    const cam = get().camera as THREE.OrthographicCamera;
    cam.zoom = fitZoom();
    cam.updateProjectionMatrix();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size.width, size.height]);
  const look = (cam: THREE.Camera) => {
    cam.position.set(...view.camera);
    controls.current?.target.set(...view.target);
    controls.current?.update();
  };
  useEffect(() => {
    const zoom = (k: number) => {
      const c = get().camera as THREE.OrthographicCamera;
      c.zoom = THREE.MathUtils.clamp(c.zoom * k, 8, 300);
      c.updateProjectionMatrix();
    };
    apiRef.current = {
      zoomIn: () => zoom(1.25),
      zoomOut: () => zoom(1 / 1.25),
      fit: () => {
        const c = get().camera as THREE.OrthographicCamera;
        look(c);
        c.zoom = fitZoom();
        c.updateProjectionMatrix();
      },
    };
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const ray = new THREE.Raycaster();
    const hit = new THREE.Vector3();
    resolverRef.current = (x, y) => {
      const { camera, gl } = get();
      const r = gl.domElement.getBoundingClientRect();
      if (x < r.left || y < r.top || x > r.right || y > r.bottom) return null;
      ray.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1), camera);
      // Ortografik kamerada ışın kamera düzleminden başlar; sahne eğikken bu nokta zeminin altında kalabilir. Geriden başlatılır.
      ray.ray.origin.addScaledVector(ray.ray.direction, -500);
      if (!ray.ray.intersectPlane(plane, hit)) return null;
      return hexAt({ x: (hit.x + CX) / R, y: (hit.z + CZ) / R });
    };
    // Canvas gecikmeli kapanır: bu sırada 2D tahta kendi kaydını yapmış olabilir, yalnız kendi kaydımızı sileriz.
    const api = apiRef.current;
    const resolver = resolverRef.current;
    return () => {
      if (apiRef.current === api) apiRef.current = null;
      if (resolverRef.current === resolver) resolverRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [get, apiRef, resolverRef, size.width, size.height]);

  const v = useMemo(() => new THREE.Vector3(), []);
  const last = useRef("");
  useFrame(({ camera, size: sz }) => {
    const cam = camera as THREE.OrthographicCamera;
    // Bakış, dönüş sınırı ona göre güncellendikten sonra oturur; yoksa eski sınır onu yarı yolda keser.
    if (placed.current !== view && controls.current?.maxAzimuthAngle === maxTurn(view)) {
      placed.current = view;
      look(cam);
    }
    // Etiket, bakış nasıl dönerse dönsün plakanın ekrandaki alt kenarındadır.
    const below = BASE * 0.8 * Math.abs(cam.getWorldDirection(v).y) * cam.zoom + 4;
    const shown: { id: string; el: HTMLElement; button: HTMLElement; tag: Tag }[] = [];
    anchors.forEach((a, id) => {
      const button = a.el?.firstElementChild as HTMLElement | null | undefined;
      if (!a.el || !button) return;
      v.copy(a.world).project(camera);
      const on = Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1;
      a.el.style.visibility = on ? "" : "hidden";
      if (on) shown.push({ id, el: a.el, button, tag: { x: ((v.x + 1) / 2) * sz.width, y: ((1 - v.y) / 2) * sz.height + below, prio: a.prio, ...measure(button) } });
    });
    const key = shown.map(({ id, tag: t }) => [id, t.x.toFixed(1), t.y.toFixed(1), t.w.full, t.prio].join()).join(";");
    if (key === last.current) return;
    last.current = key;
    placeLabels(shown.map((s) => s.tag)).forEach((p, i) => {
      const { el, button, tag } = shown[i];
      el.style.transform = `translate(${tag.x + p.dx}px, ${tag.y + p.dy}px)`;
      button.dataset.size = p.size;
      el.style.zIndex = String(tag.prio);
    });
  });
  return null;
}

export default function Board3D(props: BoardProps) {
  const { board, topo, forecast, selection, tool, editable, hover, dragging, playing, reducedMotion, onNodeActivate, onNodePointerDown, onPortPointerDown, onNodeKey, onBackground, onHover, resolverRef, apiRef, prebuilt } = props;
  const t = useT();
  useEffect(() => disposeScene, []);
  const controls = useRef<Controls | null>(null);
  const errorNodes = new Set(topo.issues.filter((i) => i.level === "error").flatMap((i) => i.nodes));
  const idle = new Set(topo.idle);
  const anchors = useMemo(() => {
    const m = new Map<string, Anchor>();
    board.nodes.forEach((n) => {
      const p = world(n.at);
      m.set(n.id, { world: new THREE.Vector3(p.x, 0, p.z), el: null, prio: 0 });
    });
    return m;
  }, [board.nodes]);
  /** 2B görünümle aynı durum: arıza ve kurulum hatası kırmızı, yolda olmayan gri, gerisi doluluğa göre. */
  const near = closeParts(forecast, t);
  const toneFor = (n: GNode): Tone => (forecast?.loads[n.id]?.down || errorNodes.has(n.id) ? "bad" : idle.has(n.id) || n.kind === "client" ? "off" : near.has(n.id) ? "close" : forecast?.loads[n.id]?.off ? "off" : toneOf(forecast?.loads[n.id]?.util));
  const pos = (id: string) => board.nodes.find((n) => n.id === id);
  // Dar yerde adını önce seçili, sonra arızalı, sonra dolmak üzere olan parça yazar.
  board.nodes.forEach((n) => {
    const tone = toneFor(n);
    anchors.get(n.id)!.prio = selection === n.id || (tool.type === "connect" && tool.from === n.id) ? SELECTED : tone === "bad" ? 2 : tone === "close" ? 1 : 0;
  });
  const [tall, setTall] = useState(false);
  const view = tall ? TALL : WIDE;
  const turn = turnOf(view);

  const down = (id: string) => (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    if (e.button !== 0) return;
    if (editable && id !== "client" && controls.current) controls.current.enabled = false;
    onNodePointerDown(id, e.nativeEvent);
  };
  const port = (id: string) => (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    if (e.button !== 0) return;
    if (controls.current) controls.current.enabled = false;
    onPortPointerDown(id, e.nativeEvent);
  };
  useEffect(() => {
    if (!dragging && controls.current) controls.current.enabled = true;
  }, [dragging]);
  useEffect(() => {
    const up = () => controls.current && (controls.current.enabled = true);
    window.addEventListener("pointerup", up);
    return () => window.removeEventListener("pointerup", up);
  }, []);

  const hoverPos = hover ? world(hover.cell) : null;
  const speed = (l: Link) => {
    const load = forecast?.loads[l.to]?.load ?? 0;
    return (0.5 + Math.min(load, 120) / 60) * (playing ? 2.5 : 1);
  };

  return (
    <div className={styles.board} role="application" aria-roledescription={t("3D mimari fabrika sahnesi")} aria-label={t("Sürükleyerek döndür, sağ tuşla kaydır, tekerlekle yakınlaştır. Bileşen etiketleri klavyeyle seçilebilir: Enter seç, ok tuşları taşı, B bağlantı başlat, Delete sat.")}>
      <Canvas
        flat
        dpr={[1, 2]}
        gl={{ antialias: true, alpha: true }}
        onPointerMissed={(e) => e.type === "click" && onBackground()}
        fallback={<div className={styles.fallback}>{t("Tarayıcınız WebGL desteklemiyor; 2D görünümü kullanın.")}</div>}
      >
        <OrthographicCamera makeDefault position={WIDE.camera} near={-200} far={400} zoom={34} />
        {/* Üç yüz üç ton: üst açık, ön orta, sağ koyu. Toplamı üst yüzde 1'i aşmaz: açık renkler yanmaz */}
        <ambientLight intensity={1.7} />
        <directionalLight position={[LIGHT.x * Math.cos(turn) + LIGHT.z * Math.sin(turn), LIGHT.y, LIGHT.z * Math.cos(turn) - LIGHT.x * Math.sin(turn)]} intensity={1.6} />
        <mesh position={[0, -MAT_DEPTH / 2 - 0.01, 0]}>
          <boxGeometry args={[SW, MAT_DEPTH, SD]} />
          <meshBasicMaterial color={mat.deep} />
          <Edges lineWidth={1.4} color={mat.line} />
        </mesh>
        <Decal map={matSheet(CENTERS, 0.94)} at={[0, 0, 0]} size={[SW, SD]} order={-1} />
        {hoverPos && <Decal map={cellMark(hover!.ok)} at={[hoverPos.x, 0.014, hoverPos.z]} size={[R * 2.02, R * 2.02]} />}
        {board.links.map((l) => {
          const a = pos(l.from);
          const b = pos(l.to);
          if (!a || !b) return null;
          const tu = forecast?.loads[l.to]?.util ?? 0;
          return <Stream key={linkKey(l)} path={stripPath(a.at, b.at, board.nodes.filter((n) => n.id !== l.from && n.id !== l.to).map((n) => n.at), BASE / R, 0)} kind={linkKind(board, l)} live={!idle.has(l.from) && !idle.has(l.to)} focus={selection === l.from || selection === l.to} speed={speed(l)} animated={!reducedMotion} count={packetCount(linkTraffic(board, forecast?.loads, l), playing)} overload={tu > 1 ? (tu - 1) / tu : 0} />;
        })}
        {board.nodes.map((n) => {
          const target = tool.type === "connect" && tool.from !== n.id ? canConnect(board, tool.from, n.id).ok : null;
          return (
            <Machine
              key={n.id}
              node={n}
              turn={turn}
              selected={selection === n.id || (tool.type === "connect" && tool.from === n.id)}
              tone={toneFor(n)}
              overload={(forecast?.loads[n.id]?.util ?? 0) >= 1}
              dim={idle.has(n.id) || dragging === n.id || target === false || !!forecast?.loads[n.id]?.down}
              target={target}
              animated={!reducedMotion}
              onDown={down(n.id)}
              onPort={editable && SOURCE_ROLES.includes(roleOf(n.kind)) ? port(n.id) : undefined}
              onHover={onHover}
            />
          );
        })}
        <OrbitControls
          ref={controls as never}
          makeDefault
          target={view.target}
          enableDamping={!reducedMotion}
          dampingFactor={0.1}
          maxPolarAngle={1.05}
          minPolarAngle={0.3}
          minAzimuthAngle={view.yaw - 0.9}
          maxAzimuthAngle={maxTurn(view)}
          mouseButtons={{ LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.PAN }}
          screenSpacePanning={false}
        />
        <Rig apiRef={apiRef} resolverRef={resolverRef} anchors={anchors} controls={controls} onTall={setTall} />
      </Canvas>

      {/* Erişilebilir etiketler: 3D nesnelerle aynı eylemler */}
      <div className={styles.labels}>
        {board.nodes.map((n) => {
          const load = forecast?.loads[n.id];
          const down = !!load?.down;
          const free = load && !down && n.kind !== "client" && !hasLimit(load) ? idleState(load, t) : null;
          const util = n.kind === "client" || down || free ? undefined : load?.util;
          const sel = selection === n.id;
          const nearly = toneFor(n) === "close";
          const target = tool.type === "connect" && tool.from !== n.id ? canConnect(board, tool.from, n.id, t) : null;
          const name = label(board, n.id, t);
          const where = t("{name}, {role}, sütun {col} satır {row}", { name, role: t(SPECS[n.kind].roleLabel), col: n.at[0] + 1, row: n.at[1] + 1 });
          return (
            <div
              key={n.id}
              ref={(el) => {
                const a = anchors.get(n.id);
                if (a) a.el = el;
              }}
              className={styles.anchor}
            >
              <button
                type="button"
                data-node={n.id}
                className={`${styles.label} ${sel ? styles.selected : ""} ${idle.has(n.id) ? styles.idle : ""}`}
                aria-pressed={sel}
                aria-label={`${where}${prebuilt.has(n.id) ? `, ${t("baştan beri burada")}` : ""}${util !== undefined ? `, ${t("tahmini doluluk %{pct} ({level})", { pct: Math.round(util * 100), level: heatLabel(util, t) })}` : ""}${nearly ? `, ${near.get(n.id)}` : ""}${free ? `, ${free.state}` : ""}${idle.has(n.id) ? `, ${t("boşta")}` : ""}${down ? `, ${t("olay nedeniyle arızalı")}` : ""}${target && !target.ok ? `. ${t("Bağlanamaz: {reason}", { reason: target.reason })}` : ""}`}
                title={target && !target.ok ? target.reason : undefined}
                onPointerDown={(e) => e.button === 0 && onNodePointerDown(n.id, e.nativeEvent)}
                onClick={(e) => e.detail === 0 && onNodeActivate(n.id)}
                onPointerEnter={(e) => onHover({ id: n.id, rect: e.currentTarget.getBoundingClientRect() })}
                onPointerLeave={() => onHover(null)}
                onFocus={(e) => e.currentTarget.matches(":focus-visible") && onHover({ id: n.id, rect: e.currentTarget.getBoundingClientRect() })}
                onBlur={() => onHover(null)}
                onKeyDown={(e) => onNodeKey(n.id, e, tall ? TURNED[e.key] : undefined)}
              >
                {(n.kind !== "client" || errorNodes.has(n.id)) && <StatusIcon tone={toneFor(n)} size={13} />}
                {prebuilt.has(n.id) && <PrebuiltMark size={12} />}
                <span className={styles.name}>{shortLabel(board, n.id, t)}</span>
                {util !== undefined && <span className={styles.pct}>{t("%{n}", { n: Math.round(util * 100) })}</span>}
                {nearly && <span className={styles.close}>{t("kıl payı")}</span>}
                {down && <span className={styles.down}>{t("Arıza")}</span>}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
