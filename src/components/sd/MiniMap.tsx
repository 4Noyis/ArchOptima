import type { T } from "@/i18n/core";
import type { SdDesign } from "@/lib/schema";
import { edgeMeta, kindMeta } from "@/lib/sd/model";

/** Galeri kartı için sunucuda çizilen küçük önizleme (aynı ızgara modelinden). */
export function SdMiniMap({ design, t, className = "" }: { design: Pick<SdDesign, "nodes" | "edges" | "title">; t: T; className?: string }) {
  const cols = Math.max(...design.nodes.map((n) => n.at[0])) + 1;
  const rows = Math.max(...design.nodes.map((n) => n.at[1])) + 1;
  const CW = 40;
  const RH = 22;
  const w = cols * CW;
  const h = rows * RH;
  const c = (n: { at: [number, number] }) => [n.at[0] * CW + CW / 2, n.at[1] * RH + RH / 2] as const;
  const byId = new Map(design.nodes.map((n) => [n.id, n]));
  return (
    <svg viewBox={`-4 -4 ${w + 8} ${h + 8}`} className={className} role="img" aria-label={t("{title}: {n} bileşen, {e} bağlantı", { title: design.title, n: design.nodes.length, e: design.edges.length })} preserveAspectRatio="xMidYMid meet">
      {design.edges.map((e, i) => {
        const a = byId.get(e.from);
        const b = byId.get(e.to);
        if (!a || !b) return null;
        const [x1, y1] = c(a);
        const [x2, y2] = c(b);
        const mx = (x1 + x2) / 2;
        return <path key={i} d={`M${x1},${y1} H${mx} V${y2} H${x2}`} fill="none" stroke={edgeMeta[e.kind].color} strokeWidth={1.4} strokeDasharray={edgeMeta[e.kind].dashed ? "3 2" : undefined} opacity={0.75} />;
      })}
      {design.nodes.map((n) => {
        const [x, y] = c(n);
        return <rect key={n.id} x={x - 13} y={y - 7} width={26} height={14} rx={3} fill="#fbf8f2" stroke={kindMeta[n.kind].color} strokeWidth={2} />;
      })}
    </svg>
  );
}
