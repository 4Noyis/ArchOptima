import type { T } from "@/i18n/core";
import type { SdDesign } from "@/lib/schema";
import { edgeMeta, kindMeta } from "@/lib/sd/model";
import { kindPaths } from "./KindMark";

/** Galeride bir ızgara hücresinin kenarı; sayfada iki kareye (2u) denk gelir. */
const CELL = 48;
const W = 34;
const H = 24;
/** Bağlantı şeridinin eni. */
const STRIP = 7;

/**
 * Galerideki küçük model: sunucuda, düzenleyicideki ızgaranın aynısından çizilir. Bütün modeller aynı
 * ölçektedir; büyük görünen tasarım gerçekten daha çok parçalıdır.
 */
export function SdMiniMap({ design, t }: { design: Pick<SdDesign, "nodes" | "edges" | "title">; t: T }) {
  const cols = Math.max(...design.nodes.map((n) => n.at[0])) + 1;
  const rows = Math.max(...design.nodes.map((n) => n.at[1])) + 1;
  const c = (n: { at: [number, number] }) => [(n.at[0] + 0.5) * CELL, (n.at[1] + 0.5) * CELL] as const;
  const byId = new Map(design.nodes.map((n) => [n.id, n]));
  const links = design.edges.flatMap((e) => {
    const a = byId.get(e.from);
    const b = byId.get(e.to);
    if (!a || !b) return [];
    const [x1, y1] = c(a);
    const [x2, y2] = c(b);
    return [{ d: `M${x1},${y1} H${(x1 + x2) / 2} V${y2} H${x2}`, m: edgeMeta[e.kind] }];
  });
  return (
    <svg
      viewBox={`0 0 ${cols * CELL} ${rows * CELL}`}
      style={{ "--w": cols * 2, "--h": rows * 2 } as React.CSSProperties}
      role="img"
      aria-label={t("{title}: {n} bileşen, {e} bağlantı", { title: design.title, n: design.nodes.length, e: design.edges.length })}
    >
      {/* Önce bütün karton şeritler, sonra üstlerindeki çizgiler: kavşakta şeritler tek parça görünür. */}
      <g fill="none" stroke="var(--color-foam-edge)" strokeWidth={STRIP} transform="translate(0 2)">
        {links.map((l, i) => <path key={i} d={l.d} />)}
      </g>
      <g fill="none" stroke="var(--color-foam)" strokeWidth={STRIP}>
        {links.map((l, i) => <path key={i} d={l.d} />)}
      </g>
      {links.map(({ d, m }, i) => (
        <path key={i} d={d} fill="none" stroke={m.color} strokeWidth={m.width * 0.8} strokeDasharray={m.dash} />
      ))}
      {design.nodes.map((n) => {
        const [x, y] = c(n);
        return (
          <g key={n.id} transform={`translate(${x - W / 2} ${y - H / 2})`}>
            <rect y="3" width={W} height={H} rx="2" fill="var(--color-foam-edge)" />
            <rect width={W} height={H} rx="2" fill="var(--color-foam)" />
            <rect x="2" y="2" width="20" height="20" rx="1" fill={kindMeta[n.kind].color} />
            <path d={kindPaths[n.kind]} transform="translate(4 4)" fill="none" stroke="var(--color-foam)" strokeWidth="1.5" />
          </g>
        );
      })}
    </svg>
  );
}
