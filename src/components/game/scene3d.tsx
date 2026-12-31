/**
 * 3B sahnenin çizim araçları: tuvalde üretilen dokular (zemin, etiket, paket) ve düz gölgeli model parçaları.
 * Dokular modül içinde önbelleklenir; sahne kapanınca disposeScene() ile GPU'dan bırakılır.
 */
import { Edges } from "@react-three/drei";
import { useMemo } from "react";
import * as THREE from "three";
import { mat } from "@/lib/theme";
import { MODELS, type Prim, type Tone } from "./isoModels";
import type { Shape } from "@/lib/game/components";
import type { Pt } from "@/lib/game/hex";
import { FRAME, GRID_X, GRID_Y, MARKS, SHEET, TICKS } from "./ruler";
import { PACKET_PATH, TONE_COLOR, type PacketShape } from "./shared";

const cache = new Map<string, THREE.Texture>();
const materials = new Map<string, THREE.SpriteMaterial>();

export function disposeScene() {
  materials.forEach((m) => m.dispose());
  cache.forEach((t) => t.dispose());
}

function canvasTexture(key: string, w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void): THREE.Texture {
  const hit = cache.get(key);
  if (hit) return hit;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  ctx.lineCap = ctx.lineJoin = "round";
  draw(ctx);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  cache.set(key, t);
  return t;
}

/** Sivri ucu yukarıda altıgen yolu. */
function hexPath(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) ctx.lineTo(cx + Math.sin((i * Math.PI) / 3) * r, cy - Math.cos((i * Math.PI) / 3) * r);
  ctx.closePath();
}

/** Başlık yazı tipi; adı next/font'un tanımladığı değişkenden okunur. */
const condensed = () => (typeof getComputedStyle === "function" && getComputedStyle(document.documentElement).getPropertyValue("--font-barlow-condensed")) || "system-ui, sans-serif";

/** Dokunun bir altıgen kenarına düşen nokta sayısı. */
const PPU = 180;
/** 2B tahtanın matı: aynı ızgara, sarı çerçeve, cetvel sayıları ve boş hücreler (ruler.ts). `cells` hücre merkezleridir. */
export const matSheet = (cells: Pt[], radius: number) =>
  canvasTexture("mat", Math.round(SHEET.w * PPU), Math.round(SHEET.h * PPU), (ctx) => {
    const x = (v: number) => (v - SHEET.x0) * PPU;
    const y = (v: number) => (v - SHEET.y0) * PPU;
    const lines = (list: [Pt, Pt][], color: string, width: number) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      for (const [a, b] of list) {
        ctx.moveTo(x(a.x), y(a.y));
        ctx.lineTo(x(b.x), y(b.y));
      }
      ctx.stroke();
    };
    ctx.fillStyle = mat.mat;
    ctx.fillRect(0, 0, SHEET.w * PPU, SHEET.h * PPU);
    ctx.globalAlpha = 0.55;
    lines([...GRID_X.map((v): [Pt, Pt] => [{ x: v, y: FRAME.y0 }, { x: v, y: FRAME.y1 }]), ...GRID_Y.map((v): [Pt, Pt] => [{ x: FRAME.x0, y: v }, { x: FRAME.x1, y: v }])], mat.line, 2);
    ctx.globalAlpha = 1;
    for (const c of cells) {
      hexPath(ctx, x(c.x), y(c.y), radius * PPU);
      ctx.fillStyle = mat.mat;
      ctx.fill();
      ctx.strokeStyle = mat.line;
      ctx.lineWidth = 4.5;
      ctx.stroke();
      const o = { x: c.x, y: c.y };
      lines([[{ ...o, x: o.x - 0.08 }, { ...o, x: o.x + 0.08 }], [{ ...o, y: o.y - 0.08 }, { ...o, y: o.y + 0.08 }]], mat.textMuted, 4.5);
    }
    lines(TICKS, mat.cutter, 4.5);
    ctx.strokeRect(x(FRAME.x0), y(FRAME.y0), (FRAME.x1 - FRAME.x0) * PPU, (FRAME.y1 - FRAME.y0) * PPU);
    ctx.font = `600 ${0.25 * PPU}px ${condensed()}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.strokeStyle = mat.mat;
    ctx.fillStyle = mat.cutter;
    ctx.lineWidth = 0.14 * PPU;
    for (const k of MARKS) {
      ctx.strokeText(String(k.n), x(k.x), y(k.y));
      ctx.fillText(String(k.n), x(k.x), y(k.y));
    }
  });

/** Bırakma hedefi: uygunsa koyu mat üstünde sarı ✓, değilse karton üstünde kırmızı ×. */
export const cellMark = (ok: boolean) =>
  canvasTexture(`cell-${ok}`, 256, 256, (ctx) => {
    hexPath(ctx, 128, 128, 118);
    ctx.fillStyle = ok ? mat.deep : mat.foam;
    ctx.fill();
    ctx.strokeStyle = ok ? mat.cutter : mat.foam;
    ctx.lineWidth = 10;
    ctx.stroke();
    ctx.strokeStyle = ok ? mat.cutter : TONE_COLOR.bad;
    ctx.lineWidth = 14;
    ctx.stroke(new Path2D(ok ? "M98 130L120 152L160 106" : "M102 102L154 154M154 102L102 154"));
  });

/** Modelin üstündeki logo etiketi: ikon ya da kısa harf. */
export const badge = (key: string, path: string | undefined, text: string | undefined, color: string) =>
  canvasTexture(`badge-${key}`, 160, 160, (ctx) => {
    ctx.beginPath();
    ctx.roundRect(14, 22, 132, 132, 12);
    ctx.fillStyle = mat.foamEdge;
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(14, 12, 132, 132, 12);
    ctx.fillStyle = mat.foam;
    ctx.fill();
    ctx.fillStyle = color;
    if (path) {
      ctx.translate(38, 36);
      ctx.scale(84 / 24, 84 / 24);
      ctx.fill(new Path2D(path));
    } else if (text) {
      ctx.font = `600 72px ${condensed()}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(text, 80, 82);
    }
  });

/** Paket biçimleri ±7,5 birimlik karede çizili (shared.ts → PACKET_PATH); 64 px'lik dokuyu bu ölçekle doldurur. */
const PACKET_SCALE = 3.75;

/** Bağlantıda ilerleyen istek: biçimi trafik türünü gösterir; düşen istek kırmızı ×. Malzemeler paylaşılır. */
export function packetMaterial(shape: PacketShape, color: string, drop: boolean): THREE.SpriteMaterial {
  const key = drop ? "drop" : `packet-${shape}-${color}`;
  let m = materials.get(key);
  if (!m) {
    const map = canvasTexture(key, 64, 64, (ctx) => {
      ctx.translate(32, 32);
      ctx.strokeStyle = mat.foam;
      if (drop) {
        const disc = new Path2D("M-26 0a26 26 0 1 0 52 0a26 26 0 1 0-52 0z");
        ctx.lineWidth = 7;
        ctx.fillStyle = TONE_COLOR.bad;
        ctx.stroke(disc);
        ctx.fill(disc);
        ctx.stroke(new Path2D("M-9-9L9 9M9-9L-9 9"));
        return;
      }
      const path = new Path2D(PACKET_PATH[shape]);
      ctx.scale(PACKET_SCALE, PACKET_SCALE);
      ctx.lineWidth = 7 / PACKET_SCALE;
      ctx.fillStyle = color;
      ctx.stroke(path);
      ctx.fill(path);
    });
    m = new THREE.SpriteMaterial({ map, depthWrite: false });
    materials.set(key, m);
  }
  return m;
}

const lerp = (c: string, to: string, k: number) => `#${new THREE.Color(c).lerp(new THREE.Color(to), k).getHexString()}`;
function toneColor(tone: Tone, color: string, led: string, dim: boolean): string {
  if (tone === "led") return led;
  if (tone === "line") return mat.inkMuted;
  const c = tone === "glass" ? mat.foam : tone === "light" ? lerp(color, mat.foam, 0.42) : tone === "dark" ? lerp(color, mat.ink, 0.62) : color;
  return dim ? lerp(c, mat.foamEdge, 0.6) : c;
}

function Piece({ p, color, basic }: { p: Prim; color: string; basic: boolean }) {
  const [x, y, z] = p.at;
  // Yalnız gövdeler ince kenar çizgisi alır; ayrıntılar sade kalır.
  const outlined = !basic && p.tone !== "glass" && p.k !== "ring" && (p.k !== "box" || Math.min(...p.size) > 0.06);
  const h = p.k === "box" ? p.size[1] : p.k === "cyl" ? p.h : 0;
  return (
    <mesh position={[x, p.k === "sphere" ? y + p.r : y + h / 2, z]} rotation={p.k === "ring" ? (p.axis === "y" ? [Math.PI / 2, 0, 0] : [0, Math.PI / 2, 0]) : undefined}>
      {p.k === "box" && <boxGeometry args={p.size} />}
      {p.k === "cyl" && <cylinderGeometry args={[p.r, p.r, p.h, 36]} />}
      {p.k === "sphere" && <sphereGeometry args={[p.r, 32, 20]} />}
      {p.k === "ring" && <torusGeometry args={[p.r, 0.028, 8, 48]} />}
      {basic ? <meshBasicMaterial color={color} /> : <meshLambertMaterial color={color} />}
      {outlined && <Edges threshold={30} lineWidth={1.1} color={lerp(color, mat.ink, 0.55)} />}
    </mesh>
  );
}

/** Servisin modeli. Soluk (boşta/arızalı) model griye çekilir; ışıkları durum rengindedir. */
export function Model({ shape, color, led, dim }: { shape: Shape; color: string; led: string; dim: boolean }) {
  const pieces = useMemo(() => MODELS[shape].map((p) => ({ p, color: toneColor(p.tone, color, led, dim) })), [shape, color, led, dim]);
  return pieces.map(({ p, color }, i) => <Piece key={i} p={p} color={color} basic={p.tone === "led" || p.tone === "line"} />);
}
