"use client";

import { ToolLogo } from "@/components/ToolLogo";
import { useT } from "@/i18n/context";
import { CELLS, HEX, hexAt, hexCenter, hexCorners, type Pt } from "@/lib/game/hex";
import { SPECS } from "@/lib/game/components";
import { SOURCE_ROLES } from "@/lib/game/board";
import { canConnect, label, linkKey, shortLabel, type Board, type Cell, type Link } from "@/lib/game/board";
import { mat } from "@/lib/theme";
import { useEffect, useRef } from "react";
import { IsoIcon } from "./IsoIcon";
import { PrebuiltMark, type BoardProps } from "./Prebuilt";
import { closeParts } from "./forecast";
import { wholeRate } from "./levelInfo";
import { COLOR, StatusIcon, type Tone } from "./StatusIcon";
import { hasLimit, idleState } from "./partStats";
import { FRAME, GRID_X, GRID_Y, MARKS, SHEET, stripPath, TICKS, unlinkSide, UNLINK_GAP } from "./ruler";
import { GAME_LOGOS, gameLogo, heat, heatLabel, LINK_KIND, linkKind, linkTraffic, packetCount, PACKET_PATH, TONE_COLOR, toneOf, type LinkKind } from "./shared";
import styles from "./game.module.css";

/** Altıgenin kenarı (çizim birimi). */
const U = 100;
/** Bundan kısa çizgi iki komşu parça arasındadır: × düğmesi üstüne sığmaz, yanına kayar. */
const SHORT = 90;
const W = SHEET.w * U;
const H = SHEET.h * U;
/** Parça, hücresinden küçüktür: komşu parçalar arasında bağlantı görünür. */
const NODE = 0.82;
/** Plakanın kalınlığı, yarıçapına göre. */
const DEPTH = 0.12;
const at = (p: Pt): Pt => ({ x: (p.x - SHEET.x0) * U, y: (p.y - SHEET.y0) * U });
const center = (c: Cell) => at(hexCenter(c));
const polygon = (o: Pt, r: number) => hexCorners(r * U).map((p) => `${(o.x + p.x).toFixed(1)},${(o.y + p.y).toFixed(1)}`).join(" ");
const SHAPE = hexCorners().map((p) => `${p.x.toFixed(3)},${p.y.toFixed(3)}`).join(" ");

/** Matın baskısı: ızgara, sarı çerçeve ve cetvel çizgileri. */
const seg = ([a, b]: [Pt, Pt]) => `M${at(a).x.toFixed(1)},${at(a).y.toFixed(1)}L${at(b).x.toFixed(1)},${at(b).y.toFixed(1)}`;
const GRID = [...GRID_X.map((x): [Pt, Pt] => [{ x, y: FRAME.y0 }, { x, y: FRAME.y1 }]), ...GRID_Y.map((y): [Pt, Pt] => [{ x: FRAME.x0, y }, { x: FRAME.x1, y }])].map(seg).join("");
const RULER = TICKS.map(seg).join("");
const CORNER = at({ x: FRAME.x0, y: FRAME.y0 });

/** Bağlantının çizim noktaları, uzunluğu ve ortası. */
function route(b: Board, l: Link): { mid: Pt; len: number; pts: Pt[] } {
  const cellOf = (id: string) => b.nodes.find((n) => n.id === id)!.at;
  const pts = stripPath(cellOf(l.from), cellOf(l.to), b.nodes.filter((n) => n.id !== l.from && n.id !== l.to).map((n) => n.at), NODE, NODE * DEPTH).map(at);
  const len = pts.slice(1).reduce((s, v, i) => s + Math.hypot(v.x - pts[i].x, v.y - pts[i].y), 0);
  return { mid: pointAt(pts, 0.5), len, pts };
}

function pointAt(pts: Pt[], t: number): Pt {
  const segs = pts.slice(1).map((v, i) => ({ a: pts[i], b: v, l: Math.hypot(v.x - pts[i].x, v.y - pts[i].y) }));
  let left = t * segs.reduce((s, x) => s + x.l, 0);
  for (const sg of segs) {
    if (left <= sg.l || sg === segs[segs.length - 1]) {
      const k = sg.l ? Math.min(1, left / sg.l) : 0;
      return { x: sg.a.x + (sg.b.x - sg.a.x) * k, y: sg.a.y + (sg.b.y - sg.a.y) * k };
    }
    left -= sg.l;
  }
  return pts[0];
}

/** Noktalardan geçen çizgi. */
const line = (pts: Pt[]) => pts.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join("");

/** Bağlantı üzerinde ilerleyen istek paketleri: trafik arttıkça aynı anda daha çok paket. */
function Packets({ d, pts, len, count, kind, overload, playing, animated }: { d: string; pts: Pt[]; len: number; count: number; kind: LinkKind; overload: number; playing: boolean; animated: boolean }) {
  if (!count) return null;
  const speed = (playing ? 240 : 110) + count * 6; // birim/sn
  const dur = Math.max(0.6, len / speed);
  const red = Math.ceil(count * Math.min(0.6, overload));
  return (
    <g>
      {Array.from({ length: count }, (_, i) => {
        const drop = i % Math.max(1, Math.round(count / Math.max(red, 1))) === 0 && red > 0;
        const body = (
          <>
            <path d={drop ? PACKET_PATH.circle : PACKET_PATH[LINK_KIND[kind].shape]} fill={drop ? TONE_COLOR.bad : LINK_KIND[kind].color} stroke={mat.foam} strokeWidth={3} paintOrder="stroke" />
            {drop && <path d="M-2.4-2.4L2.4 2.4M2.4-2.4L-2.4 2.4" stroke={mat.foam} strokeWidth={1.8} strokeLinecap="round" />}
          </>
        );
        if (!animated) {
          const p = pointAt(pts, (i + 0.5) / count);
          return (
            <g key={i} transform={`translate(${p.x} ${p.y})`}>
              {body}
            </g>
          );
        }
        return (
          // Hız ya da sayı değişince animasyon yeniden kurulur; yoksa paketler öbeklenir.
          <g key={`${i}/${count}/${dur}`}>
            {body}
            <animateMotion dur={`${dur}s`} begin={`-${((i / count) * dur).toFixed(2)}s`} repeatCount="indefinite" path={d} />
          </g>
        );
      })}
    </g>
  );
}

export default function Board2D(props: BoardProps) {
  const { board, topo, forecast, selection, tool, editable, hover, dragging, playing, reducedMotion, onNodeActivate, onNodePointerDown, onPortPointerDown, onNodeKey, onBackground, onDisconnect, onHover, resolverRef, apiRef, prebuilt } = props;
  const t = useT();
  const grid = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const errorNodes = new Set(topo.issues.filter((i) => i.level === "error").flatMap((i) => i.nodes));
  const idle = new Set(topo.idle);
  const near = closeParts(forecast, t);

  useEffect(() => {
    resolverRef.current = (x, y) => {
      const r = grid.current?.getBoundingClientRect();
      if (!r || x < r.left || y < r.top || x > r.right || y > r.bottom) return null;
      return hexAt({ x: ((x - r.left) / r.width) * SHEET.w + SHEET.x0, y: ((y - r.top) / r.height) * SHEET.h + SHEET.y0 });
    };
    apiRef.current = {
      zoomIn: () => grid.current?.style.setProperty("--zoom", String(Math.min(1.6, Number(grid.current.style.getPropertyValue("--zoom") || 1) + 0.15))),
      zoomOut: () => grid.current?.style.setProperty("--zoom", String(Math.max(0.7, Number(grid.current.style.getPropertyValue("--zoom") || 1) - 0.15))),
      fit: () => {
        grid.current?.style.setProperty("--zoom", "1");
        scroller.current?.scrollTo({ left: 0, top: 0, behavior: "smooth" });
      },
    };
    const api = apiRef.current;
    const resolver = resolverRef.current;
    return () => {
      if (resolverRef.current === resolver) resolverRef.current = null;
      if (apiRef.current === api) apiRef.current = null;
    };
  }, [resolverRef, apiRef]);

  const flowing = !reducedMotion;
  const sel = selection;
  const wires = board.links.flatMap((l) => {
    if (!board.nodes.some((n) => n.id === l.from) || !board.nodes.some((n) => n.id === l.to)) return [];
    const { len, pts } = route(board, l);
    return [{
      key: linkKey(l), len, pts, d: line(pts), kind: linkKind(board, l), traffic: linkTraffic(board, forecast?.loads, l), targetUtil: forecast?.loads[l.to]?.util ?? 0,
      live: !idle.has(l.from) && !idle.has(l.to), focus: sel === l.from || sel === l.to,
    }];
  }).sort((a, b) => Number(a.focus) - Number(b.focus)); // seçili parçanın şeritleri üstte
  const cuts = editable ? board.links.filter((l) => sel === l.from || sel === l.to).map((l) => ({ l, ...route(board, l) })) : [];
  const unlinkGap = cuts.filter((c) => c.len < SHORT).length > 1 ? UNLINK_GAP.crowded : UNLINK_GAP.alone;

  return (
    <div ref={scroller} className={styles.board2dScroll} onPointerDown={(e) => e.target === e.currentTarget && onBackground()}>
      <div ref={grid} className={styles.board2d} style={{ "--ratio": W / H } as React.CSSProperties} onClick={(e) => e.target === e.currentTarget && onBackground()}>
        {/* Mat: ızgara, sayılı çerçeve ve boş hücreler */}
        <svg className={styles.cells} viewBox={`0 0 ${W} ${H}`} aria-hidden>
          <path d={GRID} className={styles.matGrid} />
          <path d={RULER} className={styles.matFrame} />
          <rect x={CORNER.x} y={CORNER.y} width={(FRAME.x1 - FRAME.x0) * U} height={(FRAME.y1 - FRAME.y0) * U} className={styles.matFrame} />
          {MARKS.map((m) => (
            <text key={`${m.x}/${m.y}`} x={at(m).x} y={at(m).y} className={styles.matNumber}>
              {m.n}
            </text>
          ))}
          {CELLS.map((c) => {
            const on = hover && hover.cell[0] === c[0] && hover.cell[1] === c[1];
            const o = center(c);
            return (
              <g key={c.join()} className={`${styles.cell} ${on ? (hover.ok ? styles.cellOk : styles.cellBad) : ""}`} onClick={onBackground}>
                <polygon points={polygon(o, 0.94)} />
                {on && !hover.ok && <polygon points={polygon(o, 0.88)} className={styles.cellBadLine} />}
                <path d={on ? (hover.ok ? "M-12 1L-3 10L13-8" : "M-10-10L10 10M10-10L-10 10") : "M-8 0H8M0-8V8"} transform={`translate(${o.x} ${o.y})`} />
              </g>
            );
          })}
        </svg>

        {/* Bağlantı, parçaların altından geçen karton şerittir; üstünde trafiğin çizgisi ve paketleri */}
        <svg className={styles.strips} viewBox={`0 0 ${W} ${H}`} aria-hidden>
          <defs>
            <marker id="arrow-foam" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="24" markerHeight="24" markerUnits="userSpaceOnUse" orient="auto" overflow="visible">
              <path d="M0,0L10,5L0,10z" fill={mat.foam} stroke={mat.foam} strokeWidth={4} strokeLinejoin="round" />
            </marker>
          </defs>
          {wires.map(({ key, d, focus, live }) => (
            <g key={key} className={`${styles.strip} ${focus ? styles.stripSel : ""} ${live ? "" : styles.stripIdle}`}>
              {focus && <path d={d} className={styles.stripHalo} />}
              <path d={d} className={styles.stripEdge} />
              <path d={d} className={styles.stripFace} markerEnd="url(#arrow-foam)" />
            </g>
          ))}
        </svg>
        <svg className={styles.links} viewBox={`0 0 ${W} ${H}`} aria-hidden>
          <defs>
            {Object.entries(LINK_KIND).map(([k, v]) => (
              <marker key={k} id={`arrow-${k}`} viewBox="0 0 10 10" refX="10" refY="5" markerWidth="24" markerHeight="24" markerUnits="userSpaceOnUse" orient="auto">
                <path d="M0,0L10,5L0,10z" fill={v.color} />
              </marker>
            ))}
          </defs>
          {wires.map(({ key, d, pts, len, kind, traffic, targetUtil, live, focus }) => (
            <g key={key} opacity={live ? 1 : 0.6}>
              <path d={d} fill="none" stroke={LINK_KIND[kind].color} strokeWidth={focus ? 7 : 5} strokeLinecap="round" strokeLinejoin="round" markerEnd={`url(#arrow-${kind})`} strokeDasharray={live ? undefined : "8 9"} />
              {live && <Packets d={d} pts={pts} len={len} count={Math.min(packetCount(traffic, playing), len < 90 ? (targetUtil > 1 ? 2 : 1) : Infinity)} kind={kind} overload={targetUtil > 1 ? (targetUtil - 1) / targetUtil : 0} playing={playing} animated={flowing} />}
            </g>
          ))}
        </svg>

        {/* Seçili bileşenin bağlantılarını kaldırma düğmeleri */}
        {cuts.map(({ l, mid: m, len, pts }) => {
          // Kısa bağlantıda düğme oku örtmesin: çizginin yanına kayar.
          const side = unlinkSide(pts[0], pts[pts.length - 1]);
          const off = len < SHORT ? unlinkGap * U : 0;
          return (
            <button
              key={`x-${linkKey(l)}`}
              type="button"
              className={styles.unlink}
              style={{ left: `${((m.x + side.x * off) / W) * 100}%`, top: `${((m.y + side.y * off) / H) * 100}%` }}
              onClick={() => onDisconnect(l.from, l.to)}
              aria-label={t("{from} → {to} bağlantısını kaldır", { from: label(board, l.from, t), to: label(board, l.to, t) })}
              title={t("Bağlantıyı kaldır")}
            >
              ×
            </button>
          );
        })}

        {board.nodes.map((n) => {
          const spec = SPECS[n.kind];
          const { x, y } = center(n.at);
          const load = forecast?.loads[n.id];
          const down = !!load?.down;
          const free = load && !down && n.kind !== "client" && !hasLimit(load) ? idleState(load, t) : null;
          const util = n.kind === "client" || down || free ? undefined : load?.util;
          /** 3B görünümle aynı durum dili. */
          const nearly = near.get(n.id);
          const tone: Tone = down || errorNodes.has(n.id) ? "bad" : idle.has(n.id) || n.kind === "client" ? "off" : nearly ? "close" : free ? free.tone : toneOf(util);
          const isSel = sel === n.id;
          const connectSrc = tool.type === "connect" && tool.from === n.id;
          const target = tool.type === "connect" && tool.from !== n.id ? canConnect(board, tool.from, n.id, t) : null;
          const canStart = editable && SOURCE_ROLES.includes(spec.role);
          const name = label(board, n.id, t);
          const status = down ? t("olay nedeniyle arızalı, trafik almıyor") : errorNodes.has(n.id) ? t("hata var") : idle.has(n.id) ? t("boşta, trafik yolunda değil") : free ? free.state : util !== undefined ? t("tahmini doluluk %{pct} ({level})", { pct: Math.round(util * 100), level: heatLabel(util, t) }) : n.kind === "client" && load ? t("{n} istek/sn üretir", { n: wholeRate(load.load) }) : "";
          const where = t("{name}, {role}, sütun {col} satır {row}", { name, role: t(spec.roleLabel), col: n.at[0] + 1, row: n.at[1] + 1 });
          return (
            <div
              key={n.id}
              className={`${styles.node2d} ${down ? styles.nodeDown : util !== undefined && util >= 1 ? styles.nodeOver : tone === "close" ? styles.nodeClose : util !== undefined && util >= 0.85 ? styles.nodeHot : ""} ${isSel ? styles.nodeSel : ""} ${idle.has(n.id) ? styles.nodeIdle : ""} ${dragging === n.id ? styles.nodeDragging : ""} ${connectSrc ? styles.nodeSource : ""} ${target ? (target.ok ? styles.nodeTarget : styles.nodeNoTarget) : ""}`}
              style={{ left: `${(x / W) * 100}%`, top: `${(y / H) * 100}%`, width: `${((HEX * U * NODE) / W) * 100}%`, height: `${((2 * U * NODE) / H) * 100}%`, "--status": COLOR[tone] } as React.CSSProperties}
            >
              <svg className={styles.hexArt} viewBox="-0.9 -1.03 1.8 2.16" preserveAspectRatio="none" aria-hidden>
                {/* Odak ve seçim çizgisi, plakanın kalınlığı, üst yüzü ve durum halkası */}
                {["hexFocus", "hexGap", "hexHalo"].map((k) => (
                  <g key={k} className={styles[k]}>
                    <polygon points={SHAPE} transform={`translate(0 ${DEPTH})`} />
                    <polygon points={SHAPE} />
                  </g>
                ))}
                <polygon points={SHAPE} className={styles.hexEdge} transform={`translate(0 ${DEPTH})`} />
                <polygon points={SHAPE} className={styles.hexShape} />
                <polygon points={SHAPE} className={styles.hexStatus} transform="scale(0.9)" />
              </svg>
              <button
                type="button"
                data-node={n.id}
                className={styles.nodeBtn}
                aria-pressed={isSel}
                aria-label={`${where}${prebuilt.has(n.id) ? `, ${t("baştan beri burada")}` : ""}${status ? `, ${status}` : ""}${tone === "close" ? `, ${nearly}` : ""}${target && !target.ok ? `. ${t("Bağlanamaz: {reason}", { reason: target.reason })}` : ""}`}
                onPointerEnter={(e) => onHover({ id: n.id, rect: e.currentTarget.getBoundingClientRect() })}
                onPointerLeave={() => onHover(null)}
                onFocus={(e) => e.currentTarget.matches(":focus-visible") && onHover({ id: n.id, rect: e.currentTarget.getBoundingClientRect() })}
                onBlur={() => onHover(null)}
                onPointerDown={(e) => e.button === 0 && onNodePointerDown(n.id, e.nativeEvent)}
                onClick={(e) => {
                  if (e.detail === 0) onNodeActivate(n.id); // klavye etkinleştirmesi; fare tıklaması sürükleme denetleyicisinden gelir
                }}
                onKeyDown={(e) => onNodeKey(n.id, e)}
              >
                <span className={styles.nodeArt}>
                  <IsoIcon kind={n.kind} led={COLOR[tone]} />
                  {GAME_LOGOS[n.kind] && (
                    <span className={styles.logoChip}>
                      <ToolLogo logo={gameLogo(n.kind, t)} size={14} />
                    </span>
                  )}
                </span>
                <b>{shortLabel(board, n.id, t)}</b>
                <small>
                  {(n.kind !== "client" || errorNodes.has(n.id)) && <StatusIcon tone={tone} size={13} />}
                  {n.kind === "client" ? (load ? t("{n} istek/sn", { n: wholeRate(load.load) }) : "") : down ? t("Arıza") : idle.has(n.id) ? t("boşta") : free ? free.state : util !== undefined ? <span className={tone === "close" ? styles.closePct : ""}>{t("%{n}", { n: Math.round(util * 100) })}</span> : ""}
                  {tone === "close" && <span className={styles.closeWord}>{t("kıl payı")}</span>}
                </small>
                {n.kind !== "client" && !free && (
                  <span className={styles.meter} aria-hidden>
                    <i style={{ width: `${Math.min(100, (util ?? 0) * 100)}%`, background: tone === "close" ? COLOR.close : heat(util) }} />
                  </span>
                )}
              </button>
              {prebuilt.has(n.id) && (
                <span className={styles.nodeMark}>
                  <PrebuiltMark />
                </span>
              )}
              {canStart && (
                <span
                  className={styles.port}
                  role="presentation"
                  title={t("Sürükleyip başka bir bileşene bırakarak bağla")}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    if (e.button === 0) onPortPointerDown(n.id, e.nativeEvent);
                  }}
                />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
