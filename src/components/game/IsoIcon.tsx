import { roleOf, SPECS, type ComponentKind } from "@/lib/game/components";
import { mat } from "@/lib/theme";
import { MODELS, ROLE_COLOR, type Prim, type Tone } from "./isoModels";

/* 30° izometrik izdüşüm: üst yüz açık, sol yüz ana renk, sağ yüz koyu. */
type P = [number, number];
const C = Math.cos(Math.PI / 6);
const iso = (x: number, y: number, z: number): P => [(x - z) * C, (x + z) / 2 - y];
const pts = (list: P[]) => list.map(([x, y]) => `${x.toFixed(3)},${y.toFixed(3)}`).join(" ");
/** Zemindeki birim çemberin izdüşümü: yarı eksenler. */
const EX = Math.sqrt(1.5);
const EY = Math.SQRT1_2;

const mix = (c: string, to: string, pct: number) => `color-mix(in srgb, ${c}, ${to} ${pct}%)`;
function faces(tone: Tone, color: string, led: string): [string, string, string] {
  if (tone === "led") return [led, led, led];
  if (tone === "glass") return [mat.foam, mat.foam, mat.foam2];
  if (tone === "line") return [mat.inkMuted, mat.inkMuted, mat.inkMuted];
  const c = tone === "light" ? mix(color, mat.foam, 45) : tone === "dark" ? mix(color, mat.ink, 55) : color;
  return [mix(c, mat.foam, 32), c, mix(c, mat.ink, 30)];
}

/** Halkanın izleyiciye bakan yarısı. */
function halfRing(p: Extract<Prim, { k: "ring" }>): P[] {
  const [x, y, z] = p.at;
  return Array.from({ length: 25 }, (_, i) => {
    const a = (i / 24) * Math.PI - Math.PI / 4;
    const [u, v] = [Math.cos(a) * p.r, Math.sin(a) * p.r];
    return p.axis === "y" ? iso(x + u, y, z + v) : iso(x, y + v, z + u);
  });
}

function box(p: Extract<Prim, { k: "box" }>): [P[], P[], P[]] {
  const [x, y, z] = p.at;
  const [w, h, d] = [p.size[0] / 2, p.size[1], p.size[2] / 2];
  const v = (sx: number, top: boolean, sz: number) => iso(x + sx * w, y + (top ? h : 0), z + sz * d);
  return [
    [v(-1, true, -1), v(1, true, -1), v(1, true, 1), v(-1, true, 1)],
    [v(-1, true, 1), v(1, true, 1), v(1, false, 1), v(-1, false, 1)],
    [v(1, true, 1), v(1, true, -1), v(1, false, -1), v(1, false, 1)],
  ];
}

function Shape({ p, color, led }: { p: Prim; color: string; led: string }) {
  const [top, left, right] = faces(p.tone, color, led);
  if (p.k === "box") {
    const f = box(p);
    return (
      <>
        <polygon points={pts(f[1])} fill={left} />
        <polygon points={pts(f[2])} fill={right} />
        <polygon points={pts(f[0])} fill={top} />
      </>
    );
  }
  if (p.k === "ring") return <polyline points={pts(halfRing(p))} fill="none" stroke={top} strokeWidth={0.07} strokeLinecap="round" />;
  if (p.k === "sphere") {
    const [cx, cy] = iso(p.at[0], p.at[1] + p.r, p.at[2]);
    return (
      <>
        <circle cx={cx} cy={cy} r={p.r * EX} fill={left} />
        <ellipse cx={cx - 0.24} cy={cy - 0.3} rx={p.r * 0.6} ry={p.r * 0.45} fill={top} opacity={0.7} />
      </>
    );
  }
  const [cx, base] = iso(...p.at);
  const [rx, ry] = [p.r * EX, p.r * EY];
  const y = base - p.h;
  return (
    <>
      <path d={`M${cx - rx} ${y}V${base}A${rx} ${ry} 0 0 0 ${cx + rx} ${base}V${y}Z`} fill={left} />
      <path d={`M${cx + rx * 0.45} ${y}V${base + ry * 0.893}A${rx} ${ry} 0 0 0 ${cx + rx} ${base}V${y}Z`} fill={right} />
      <ellipse cx={cx} cy={y} rx={rx} ry={ry} fill={top} />
    </>
  );
}

/** Modelin sınırlarını kare bir görünüme sığdırır. */
function viewBox(prims: Prim[]): string {
  const all = prims.flatMap((p): P[] => {
    if (p.k === "box") return box(p).flat();
    if (p.k === "ring") return halfRing(p);
    const h = p.k === "cyl" ? p.h : p.r;
    const ry = p.r * (p.k === "cyl" ? EY : EX);
    const [cx, base] = iso(...p.at);
    return [[cx - p.r * EX, base - h - ry], [cx + p.r * EX, base + (p.k === "cyl" ? ry : 0)]];
  });
  const [xs, ys] = [all.map((p) => p[0]), all.map((p) => p[1])];
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const s = Math.max(x1 - x0, y1 - y0) + 0.08;
  return `${(x0 + x1 - s) / 2} ${(y0 + y1 - s) / 2} ${s} ${s}`;
}
const VIEW = Object.fromEntries(Object.entries(MODELS).map(([k, v]) => [k, viewBox(v)]));

/** Servisin 3B sahnedeki modelinin küçük SVG hâli. `led` durum rengidir. */
export function IsoIcon({ kind, led = mat.foamEdge, className }: { kind: ComponentKind; led?: string; className?: string }) {
  const shape = SPECS[kind].shape;
  return (
    <svg className={className} viewBox={VIEW[shape]} aria-hidden focusable="false">
      {MODELS[shape].map((p, i) => (
        <Shape key={i} p={p} color={ROLE_COLOR[roleOf(kind)]} led={led} />
      ))}
    </svg>
  );
}
