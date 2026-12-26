"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState, useSyncExternalStore } from "react";
import { m, upper, type T } from "@/i18n/core";
import { useI18n, useT } from "@/i18n/context";
import { saveHandoffs, useHandoff } from "@/i18n/handoff";
import { analyze, byId, canConnect, canOccupy, label, nodeAt, SOURCE_ROLES, type Cell } from "@/lib/game/board";
import { cardOf } from "@/lib/game/cards";
import { EVENTS, type EventId } from "@/lib/game/events";
import { BOARD, SPECS, roleOf, type ComponentKind } from "@/lib/game/components";
import { affordable, newRun, reduceRun, refundFor, scenarioOf, type Action, type Run } from "@/lib/game/run";
import { SCENARIOS, TUTORIAL } from "@/lib/game/scenario";
import type { LevelDef } from "@/lib/game/levels/types";
import { CHECKPOINT_REWARD, checkpointAfter, storyOf, WELCOME, type Quiz } from "@/lib/game/story";
import { currentStep, TUTORIAL_STEPS } from "@/lib/game/tutorial";
import ScenarioSelect from "./ScenarioSelect";
import { Coach, Narrator, NarratorNote, type NarratorChoice } from "./Narrator";
import { IsoIcon } from "./IsoIcon";
import { COLOR, StatusIcon } from "./StatusIcon";
import { markCleared, markStars, markTourSeen, tourSeen } from "./progress";
import { newSeed } from "./seed";
import { starsOf } from "@/lib/game/levels/stars";
import type { WaveResult } from "@/lib/game/simulation";
import { billOf } from "./bill";
import Board2D from "./Board2D";
import Catalog from "./Catalog";
import { focusSoon, INSPECTOR, NEXT_STEP, partButton } from "./focus";
import { shownHit, wholeRate } from "./levelInfo";
import { BrokenRules, DAMAGE_WORD, DamageIcon } from "./Damage";
import { DialSetting } from "./Dial";
import { closeParts, forecastFor } from "./forecast";
import { capacityText, loadState, passedText } from "./partStats";
import { isPrebuilt, PrebuiltMark } from "./Prebuilt";
import { Goals, StarRating } from "./Stars";
import { HoverCard, shopSummary, type Rect } from "./HoverCard";
import WaveBar from "./WaveBar";
import { CATEGORY_COLOR, heat, LINK_KIND, linkKind, PACKET_PATH, type LinkKind, type Tool, type ViewProps } from "./shared";
import styles from "./game.module.css";

const Board3D = dynamic(() => import("./Board3D"), {
  ssr: false,
  loading: () => <Loading3D />,
});

function Loading3D() {
  const t = useT();
  return <div className={styles.webglFallback}>{t("3D fabrika hazırlanıyor…")}</div>;
}

/** Açık anlatım: karşılama turu, etkin senaryonun hikâyesi ya da kazanınca sorulan kapanış sorusu. */
type Scene = "welcome" | "story" | "debrief" | null;

type DragPayload = { type: "place"; kind: ComponentKind } | { type: "move"; id: string } | { type: "link"; from: string };
type DragState = { payload: DragPayload; x: number; y: number; cell: Cell | null; moved: boolean };

const RM = "(prefers-reduced-motion: reduce)";
function useReducedMotion() {
  return useSyncExternalStore(
    (on) => {
      const m = window.matchMedia(RM);
      m.addEventListener("change", on);
      return () => m.removeEventListener("change", on);
    },
    () => window.matchMedia(RM).matches,
    () => false,
  );
}

const money = (n: number) => `$${n}`;
const pct = (u: number, t: T) => t("%{n}", { n: Math.round(u * 100) });

export default function Game() {
  const { lang, t } = useI18n();
  const reducer = useCallback((r: Run, a: Action) => reduceRun(r, a, t), [t]);
  const [run, dispatch] = useReducer(reducer, undefined, () => newRun(1));
  const [scene, setScene] = useState<Scene>(null);
  /** Öğreticide "Anladım" denmiş adımlar. */
  const [acked, setAcked] = useState<string[]>([]);
  const resumed = useRef(false);
  useHandoff("game", { run, scene, acked }, (saved) => {
    dispatch({ type: "restore", run: saved.run });
    setScene(saved.scene);
    setAcked(saved.acked);
    resumed.current = saved.run.phase !== "select";
  });
  // Sayfa yenilenince de koşu, tohumuyla birlikte kaldığı yerden sürer.
  useEffect(() => {
    window.addEventListener("pagehide", saveHandoffs);
    return () => window.removeEventListener("pagehide", saveHandoffs);
  }, []);
  // İlk giriş: öğretici tahtası arkada açılır, anlatıcı neyin nerede olduğunu gösterir.
  useEffect(() => {
    if (resumed.current || tourSeen()) return;
    dispatch({ type: "start", scenario: TUTORIAL.id, seed: newSeed(0) });
    setScene("welcome");
  }, []);
  const runRef = useRef(run);
  useLayoutEffect(() => {
    runRef.current = run;
  });
  useEffect(() => {
    if (run.phase !== "won") return;
    markCleared(run.scenario);
    const stars = starsOf(run);
    if (stars) markStars(run.scenario, stars);
  }, [run]);
  const [rawTool, setTool] = useState<Tool>({ type: "none" });
  const [drag, setDrag] = useState<DragState | null>(null);
  const [playing, setPlaying] = useState(false);
  const [drawer, setDrawer] = useState(true);
  /** Ekrandaki soruya (mülakat ya da dalga arası) verilen cevap: seçenek sırası. */
  const [answer, setAnswer] = useState<number | null>(null);
  /** Üzerine gelinen parça: katalogda türü, tahtada kimliğiyle. */
  const [tip, setTip] = useState<{ kind: ComponentKind; id?: string; rect: Rect } | null>(null);
  const reducedMotion = useReducedMotion();
  const resolverRef = useRef<ViewProps["resolverRef"]["current"]>(null);
  const apiRef = useRef<ViewProps["apiRef"]["current"]>(null);
  const suppressClick = useRef(false);
  const firstCard = useRef<HTMLButtonElement>(null);
  const debriefLink = useRef<HTMLButtonElement>(null);

  const editable = run.phase === "build" && !playing;
  const tool: Tool = editable ? rawTool : { type: "none" };
  const sc = scenarioOf(run);
  const wave = sc.waves[run.waveIndex];
  const scNum = SCENARIOS.indexOf(sc) + 1;
  const nextScenario = SCENARIOS[scNum];
  const topo = useMemo(() => analyze(run.board, t), [run.board, t]);
  const forecast = useMemo(() => (run.phase === "build" ? forecastFor(run, run.waveIndex, t) : null), [run, t]);
  const last = run.history.at(-1);
  /** Tahtada gösterilen yük: kurulumda tahmin, dalgadan sonra gerçekleşen sonuç. */
  const shownLoads = run.phase === "build" && !playing ? forecast : (last ?? null);
  const selected = run.selection ? byId(run.board, run.selection) : undefined;
  const prebuilt = useMemo(() => new Set(run.board.nodes.filter((n) => isPrebuilt(run, n)).map((n) => n.id)), [run]);

  // Kart penceresi ya da kapanış açılınca klavye oraya geçer.
  useEffect(() => {
    if (playing) return;
    if (run.phase === "cards") firstCard.current?.focus();
    if (run.phase === "won" || run.phase === "lost") focusSoon(NEXT_STEP);
  }, [run.phase, playing]);
  useEffect(() => {
    if (!run.notice) return;
    const timer = setTimeout(() => dispatch({ type: "dismiss" }), run.notice.tone === "error" ? 9000 : 4500);
    return () => clearTimeout(timer);
  }, [run.notice]);

  /* -------------------------- eylemler -------------------------- */

  const activateNode = (id: string) => {
      const r = runRef.current;
      if (tool.type === "connect") {
        if (id === tool.from) return setTool({ type: "none" });
        const ok = canConnect(r.board, tool.from, id, t);
        dispatch({ type: "connect", from: tool.from, to: id });
        if (ok.ok) setTool({ type: "none" });
        return;
      }
      dispatch({ type: "select", id: r.selection === id ? null : id });
  };

  /** Satılan parçanın düğmesi kalkar: odak ona istek gönderen parçaya, yoksa istemciye geçer. */
  const sell = (id: string) => {
    const from = run.board.links.find((l) => l.to === id)?.from ?? "client";
    dispatch({ type: "remove", id });
    focusSoon(partButton(from));
  };
  const disconnect = (from: string, to: string) => {
    dispatch({ type: "disconnect", from, to });
    focusSoon(INSPECTOR, partButton(from));
  };

  const startConnect = (id: string) => {
    const n = byId(runRef.current.board, id);
    if (!n || !editable) return;
    if (!SOURCE_ROLES.includes(roleOf(n.kind))) {
      dispatch({ type: "notify", tone: "error", text: t("{name} bağlantı başlatmaz: yalnız kendisine gelen sorguları yanıtlar. Bir sunucuyu ya da birincil veritabanını seçip buraya bağlayın.", { name: label(runRef.current.board, id, t) }) });
      return;
    }
    dispatch({ type: "select", id });
    setTool({ type: "connect", from: id });
  };

  const hoverOk = (r: Run, p: DragPayload, cell: Cell): boolean => {
    if (p.type === "place") return canOccupy(r.board, cell).ok && affordable(r, p.kind).ok;
    if (p.type === "move") return canOccupy(r.board, cell, p.id).ok;
    const target = nodeAt(r.board, cell);
    return !!target && canConnect(r.board, p.from, target.id).ok;
  };

  const drop = (p: DragPayload, cell: Cell | null) => {
    const r = runRef.current;
    if (!cell) {
      if (p.type !== "link") dispatch({ type: "dismiss" });
      return;
    }
    if (p.type === "place") dispatch({ type: "place", kind: p.kind, at: cell });
    else if (p.type === "move") {
      if (r.phase === "build") dispatch({ type: "move", id: p.id, at: cell });
    } else {
      const target = nodeAt(r.board, cell);
      if (target) {
        dispatch({ type: "connect", from: p.from, to: target.id });
        setTool({ type: "none" });
      }
    }
  };

  const tap = (p: DragPayload) => {
    if (p.type === "place") dispatch({ type: "place", kind: p.kind });
    else if (p.type === "move") activateNode(p.id);
    else startConnect(p.from);
  };

  const startDrag = (payload: DragPayload, e: PointerEvent) => {
    const sx = e.clientX;
    const sy = e.clientY;
    let moved = false;
    let cell: Cell | null = null;
    const canDrag = payload.type === "place" ? runRef.current.phase === "build" : editable && !(payload.type === "move" && payload.id === "client");
    const move = (ev: PointerEvent) => {
      if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) > 6) moved = true;
      if (!moved || !canDrag) return;
      cell = resolverRef.current?.(ev.clientX, ev.clientY) ?? null;
      setDrag({ payload, x: ev.clientX, y: ev.clientY, cell, moved });
    };
    const end = (ev: PointerEvent) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("keydown", esc);
      setDrag(null);
      suppressClick.current = true;
      setTimeout(() => (suppressClick.current = false), 0);
      if (!moved) return tap(payload);
      if (!canDrag) return;
      drop(payload, resolverRef.current?.(ev.clientX, ev.clientY) ?? cell);
    };
    const cancel = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("keydown", esc);
      setDrag(null);
    };
    const esc = (ev: KeyboardEvent) => ev.key === "Escape" && cancel();
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", cancel);
    window.addEventListener("keydown", esc);
  };

  const onNodeKey = (id: string, e: React.KeyboardEvent) => {
    const n = byId(run.board, id);
    if (!n) return;
    const dirs: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (dirs[e.key] && editable && id !== "client") {
      e.preventDefault();
      dispatch({ type: "move", id, at: [n.at[0] + dirs[e.key][0], n.at[1] + dirs[e.key][1]] });
    } else if ((e.key === "Delete" || e.key === "Backspace") && editable) {
      e.preventDefault();
      if (!e.repeat) sell(id); // basılı tutulan tuş, odağın geçtiği parçayı da satmasın
    } else if (e.key.toLowerCase() === "b" && editable) {
      e.preventDefault();
      startConnect(id);
    } else if (e.key === "Escape") {
      setTool({ type: "none" });
      dispatch({ type: "select", id: null });
    }
  };

  const runWave = () => {
    const next = reduceRun(run, { type: "test" }, t);
    dispatch({ type: "test" });
    if (next.history.length > run.history.length) {
      dispatch({ type: "select", id: null });
      setPlaying(true);
      setTimeout(() => setPlaying(false), reducedMotion ? 300 : 2600);
    }
  };

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setTool({ type: "none" });
      setTip(null);
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, []);

  /* -------------------------- anlatıcı -------------------------- */

  const startScenario = (id: string) => {
    dispatch({ type: "menu" });
    dispatch({ type: "start", scenario: id, seed: newSeed(run.seed) });
    setAcked([]);
    setScene("story");
  };
  /** Dalga arası soru; açık bir sahne varsa o kapanınca gelir. */
  const checkpoint = run.phase === "question" && !playing && !scene ? checkpointAfter(run.scenario, run.waveIndex) : undefined;
  const talking = scene !== null || !!checkpoint;
  const closeScene = () => {
    setAnswer(null);
    if (checkpoint) return dispatch({ type: "continue" });
    if (scene === "welcome") markTourSeen();
    // Cevap balonu yeniden kurar; odağın döneceği yeri burada söylemek gerekir.
    if (scene === "debrief") setTimeout(() => debriefLink.current?.focus());
    else focusSoon(NEXT_STEP);
    setScene(null);
  };
  const tutorial = run.scenario === TUTORIAL.id;
  const story = storyOf(sc.id);
  const debrief = scene === "debrief" ? sc.level?.debrief : undefined;
  const quiz: Quiz = checkpoint ?? debrief ?? story;
  const picked = scene !== "welcome" && answer !== null ? quiz.answers[answer] : null;
  const sceneLines = scene === "welcome" ? WELCOME : picked ? [{ text: picked.reply, mood: picked.good ? "happy" : "worried" } as const] : quiz.intro;
  const firstAnswer = run.answered[run.waveIndex];
  const checkpointNote = !checkpoint
    ? debrief && t("Kapanış sorusu · ödülü yok, merak için")
    : !picked
      ? firstAnswer === undefined
        ? t("Dalga arası soru · doğru cevap +${n}", { n: CHECKPOINT_REWARD })
        : t("Dalga arası soru · ödül yalnız ilk cevaba")
      : picked.good && firstAnswer === answer
        ? t("Bütçene +${n} eklendi", { n: CHECKPOINT_REWARD })
        : t("Bu sorudan ödül yok, oyun devam ediyor");
  const sceneChoices: NarratorChoice[] =
    scene === "welcome"
      ? tutorial
        ? [
            { label: m("Birlikte kuralım"), primary: true, onSelect: closeScene },
            {
              label: m("Senaryolara geç"),
              onSelect: () => {
                closeScene();
                dispatch({ type: "menu" });
              },
            },
          ]
        : [{ label: m("İşe koyulalım"), primary: true, onSelect: closeScene }]
      : picked
        ? [...(picked.good ? [] : [{ label: m("Başka cevap ver"), onSelect: () => setAnswer(null) }]), { label: checkpoint ? m("Kart seçmeye geç") : debrief ? m("Bitir") : m("Kurmaya başla"), primary: true, onSelect: closeScene }]
        : quiz.answers.map((a, i) => ({
            label: a.text,
            primary: i === 0,
            onSelect: () => {
              setAnswer(i);
              if (checkpoint) dispatch({ type: "answer", choice: i });
            },
          }));
  const coach = tutorial && !scene && !playing && (run.phase === "build" || run.phase === "cards") ? currentStep(run, acked) : null;

  /* -------------------------- ekranlar -------------------------- */

  if (run.phase === "select")
    return (
      <main className={styles.game}>
        <div className={styles.top}>
          <span className={styles.eyebrow}>{t("ARCHOPTIMA / MİMARİ ARENASI")}</span>
          <span>{t("OYUN PROTOTİPİ · SİMÜLASYON")}</span>
        </div>
        <ScenarioSelect current={run.scenario} onStart={startScenario} />
      </main>
    );

  const viewProps: ViewProps = {
    board: run.board,
    topo,
    forecast: shownLoads,
    selection: run.selection,
    tool,
    editable,
    hover: drag?.moved && drag.cell ? { cell: drag.cell, ok: hoverOk(run, drag.payload, drag.cell) } : null,
    dragging: drag?.moved && drag.payload.type === "move" ? drag.payload.id : null,
    playing,
    reducedMotion,
    onNodeActivate: activateNode,
    onNodePointerDown: (id, e) => startDrag({ type: "move", id }, e),
    onPortPointerDown: (id, e) => startDrag({ type: "link", from: id }, e),
    onNodeKey,
    onBackground: () => {
      if (tool.type !== "none") setTool({ type: "none" });
      else if (run.selection) dispatch({ type: "select", id: null });
    },
    onDisconnect: disconnect,
    onHover: (h) => {
      const n = h && byId(run.board, h.id);
      setTip(n ? { kind: n.kind, id: n.id, rect: h.rect } : null);
    },
    resolverRef,
    apiRef,
  };

  /** Ayarın parçasını seçer, paneli açılınca seçili seçeneğe odaklanır. */
  const openDial = () => {
    const part = run.board.nodes.find((n) => n.kind === sc.level?.dial?.on);
    if (!part) return;
    dispatch({ type: "select", id: part.id });
    setTimeout(() => {
      const dial = document.querySelector("[data-dial]");
      dial?.scrollIntoView({ block: "nearest" });
      dial?.querySelector<HTMLInputElement>("input:checked")?.focus({ preventScroll: true });
    });
  };

  /** Kazanılan koşunun yıldızları; yıldızsız bölümde ve kayıpta null. */
  const won = run.phase === "won" ? starsOf(run) : null;
  const broken = last?.broken ?? [];
  const dialogOpen = run.phase === "cards" && !playing;
  const finished = (run.phase === "lost" || run.phase === "won") && !playing;
  const nodeCount = run.board.nodes.length - 1;
  const inherited = prebuilt.size > 0;
  /** Dükkânda ve parça kartında yazan önbellek isabeti; "Önbellek ısıtma" kartı onu kalıcı yükseltir. */
  const hit = shownHit(sc, run.mods.cacheHit);

  return (
    // Basılı tutulan tuş, odağın yeni geçtiği düğmeye de basmasın.
    <main className={styles.game} onKeyDownCapture={(e) => e.repeat && (e.key === "Enter" || e.key === " ") && e.preventDefault()}>
      <div inert={dialogOpen || talking}>
        {/* ------------------------------ HUD ------------------------------ */}
        <header className={styles.hud}>
          <div className={styles.hudTitle}>
            <p className={styles.eyebrow}>
              <button type="button" className={styles.backLink} onClick={() => dispatch({ type: "menu" })}>
                {t("← Senaryolar")}
              </button>{" "}
              <button type="button" className={styles.backLink} onClick={() => setScene("story")}>
                {t("Soruyu dinle")}
              </button>{" "}
              <button type="button" className={styles.backLink} onClick={() => setScene("welcome")}>
                {t("Nerede ne var?")}
              </button>
            </p>
            <h1>
              {t(sc.title)}: <em>{t(wave.label)}</em>
            </h1>
          </div>
          <ol className={styles.track} data-tour="waves" aria-label={t("Dalga ilerlemesi")}>
            {sc.waves.map((w, i) => {
              const h = run.history[i];
              const st = h ? (h.survived ? "passed" : "failed") : i === run.waveIndex ? "current" : "";
              return (
                <li key={i} className={st ? styles[st] : ""} title={w.event ? `${t(EVENTS[w.event].title)}: ${t(EVENTS[w.event].effect)}` : undefined} aria-label={`${t("{n}. dalga, {requests} istek", { n: i + 1, requests: w.requests })}${w.event ? `, ${t("konu: {title}", { title: t(EVENTS[w.event].title) })}` : ""}: ${h ? (h.survived ? t("geçildi") : t("başarısız")) : i === run.waveIndex ? t("sıradaki") : t("bekliyor")}`}>
                  <b>{i + 1}</b>
                  {w.event && (
                    <i className={styles.trackEvent} aria-hidden>
                      {EVENTS[w.event].icon}
                    </i>
                  )}
                </li>
              );
            })}
          </ol>
          <div className={styles.budget} data-tour="budget" title={t("harcanan {spent} · kazanılan {earned}", { spent: money(run.spent), earned: money(run.earned) })}>
            <span className={styles.srOnly}>{t("Kalan bütçe {n} dolar", { n: run.budget })}</span>
            <strong aria-hidden>{money(run.budget)}</strong>
          </div>
        </header>

        <WaveBar run={run} topo={topo} forecast={forecast} playing={playing} onStart={runWave} onShow={(id) => dispatch({ type: "select", id })} onDial={openDial} />

        {/* ---------------------------- Tahta ---------------------------- */}
        <section className={`${styles.stage} ${sc.level ? styles.stageLevel : ""} ${coach ? styles.stageCoached : ""}`} aria-label={t("Mimari alanı")}>
          <div className={`${styles.stageView} ${playing ? styles.stagePlaying : ""}`} data-tour="board">
            {run.view === "2d" ? <Board2D {...viewProps} prebuilt={prebuilt} /> : <Board3D {...viewProps} prebuilt={prebuilt} />}
            <div className={styles.stageBar}>
              <div className={styles.segment} role="group" aria-label={t("Görünüm")}>
                {(["2d", "3d"] as const).map((v) => (
                  <button key={v} type="button" aria-pressed={run.view === v} onClick={() => dispatch({ type: "setView", view: v })}>
                    {v.toUpperCase()}
                  </button>
                ))}
              </div>
              <div className={styles.zoom} role="group" aria-label={t("Yakınlaştırma")}>
                <button type="button" onClick={() => apiRef.current?.zoomOut()} aria-label={t("Uzaklaştır")}>
                  −
                </button>
                <button type="button" onClick={() => apiRef.current?.fit()} aria-label={t("Sığdır")}>
                  ⤢
                </button>
                <button type="button" onClick={() => apiRef.current?.zoomIn()} aria-label={t("Yakınlaştır")}>
                  +
                </button>
              </div>
            </div>
            {tool.type === "connect" && (
              <p className={styles.toolBar} role="status">
                {t("{name} → hedefi seç", { name: label(run.board, tool.from, t) })} <button type="button" onClick={() => { setTool({ type: "none" }); focusSoon(partButton(tool.from)); }}>{t("Vazgeç (Esc)")}</button>
              </p>
            )}
            {playing && last && (
              <div className={styles.playback} role="status" aria-live="polite">
                <PlaybackCounter result={last} level={sc.level} ms={reducedMotion ? 300 : 2600} />
                <i style={{ animationDuration: reducedMotion ? "0.3s" : "2.6s" }} />
              </div>
            )}
            {(run.board.links.length > 0 || inherited) && <Legend kinds={[...new Set(run.board.links.map((l) => linkKind(run.board, l)))]} prebuilt={inherited} />}
            {nodeCount === 0 && editable && <p className={styles.emptyHint}>{t("Katalogdan parça sürükle, sonra ● noktasından tutup bağla.")}</p>}
            {inherited && editable && run.waveIndex === 0 && nodeCount === prebuilt.size && !selected && <p className={styles.emptyHint}>{t("Bu parçalar sana kaldı. Üstlerine ekle; satarsan para gelmez.")}</p>}
            {selected && !finished && (
              <Inspector
                key={selected.id}
                run={run}
                id={selected.id}
                editable={editable}
                forecastLoads={shownLoads}
                tool={tool}
                onClose={() => {
                  dispatch({ type: "select", id: null });
                  focusSoon(partButton(selected.id));
                }}
                onConnect={(to) => {
                  dispatch({ type: "connect", from: selected.id, to });
                  focusSoon(INSPECTOR);
                }}
                onDisconnect={disconnect}
                onMove={(at) => dispatch({ type: "move", id: selected.id, at })}
                onSell={() => sell(selected.id)}
                onStartConnect={() => startConnect(selected.id)}
                onDial={(option) => dispatch({ type: "dial", option })}
              />
            )}
            {finished && last && (
              <div className={styles.finishWrap}>
                <section className={styles.finish} aria-live="polite">
                  <NarratorNote line={run.phase === "won" ? storyOf(sc.id).won : storyOf(sc.id).lost} />
                  <h2 className={`${styles.statusLine} ${run.phase === "won" ? styles.good : styles.bad}`}>
                    <StatusIcon tone={run.phase === "won" ? "ok" : "bad"} size={22} />
                    {run.phase === "won" ? t("Sefer kazanıldı!") : t("Bir daha dene")}
                    {won && <StarRating row={won} />}
                  </h2>
                  {sc.level && <BrokenRules level={sc.level} broken={broken} text="why" label={t("Tutmayan kurallar")} />}
                  {won ? <Goals level={sc.level!} earned={won} className={styles.goalsList} /> : !broken.some((i) => t(sc.level!.rules[i].why) === last.why) && <p>{last.why}</p>}
                  {run.phase === "won" && sc.level?.debrief && (
                    <button ref={debriefLink} type="button" className={styles.backLink} onClick={() => setScene("debrief")}>
                      {t("Mimar'ın son bir sorusu var")}
                    </button>
                  )}
                  {run.phase === "won" && nextScenario && (
                    <button type="button" className={styles.primary} data-next onClick={() => startScenario(nextScenario.id)}>
                      {t("Sıradaki: {title}", { title: t(nextScenario.title) })} <span aria-hidden>→</span>
                    </button>
                  )}
                  <div>
                    <button
                      type="button"
                      data-next={run.phase === "won" && nextScenario ? undefined : true}
                      onClick={() => {
                        focusSoon(NEXT_STEP);
                        setAcked([]);
                        dispatch({ type: "restart", seed: newSeed(run.seed) });
                      }}
                    >
                      {t("Yeniden oyna")}
                    </button>
                    <button type="button" onClick={() => dispatch({ type: "menu" })}>
                      {t("Senaryo seç")}
                    </button>
                  </div>
                </section>
              </div>
            )}
          </div>
          <Catalog
            run={run}
            hit={hit}
            open={drawer}
            onToggle={() => {
              setDrawer(!drawer);
              setTip(null);
            }}
            onGrab={(kind, e) => startDrag({ type: "place", kind }, e)}
            onPick={(kind) => {
              if (!suppressClick.current) dispatch({ type: "place", kind });
            }}
            onHover={setTip}
          />
        </section>

        <details className={styles.note}>
          <summary>{t("Kurallar ve kısayollar")}</summary>
          <p className={styles.keys}>
            {t("Klavye: bileşene Tab →")} <kbd>Enter</kbd> {t("seç")} · <kbd>←↑→↓</kbd> {t("taşı")} · <kbd>B</kbd> {t("bağlantı başlat")} · <kbd>Delete</kbd> {t("sat")} · <kbd>Esc</kbd> {t("vazgeç. Görünüm değişse de tahta, seçim ve ilerleme korunur.")}
          </p>
          <p>
            {t("Bütçe tek seferlik kurgu $ birimidir; bu turda alınan bileşen tam, önceki turlardan kalan yarı fiyatına satılır. Her dalga {seconds} sn; tepe hız = istek/sn × tepe çarpanı. Yük dengeleyici trafiği bağlı sunuculara eşit (round-robin) böler; o yoksa istemci yalnız tek sunucuya gidebilir. Veritabanında okuma ve yazma aynı kapasiteyi paylaşır. Gecikme = taban + her bileşende doluluğa bağlı kuyruk eğrisi; ölçülmüş p95 değildir. Gerçek benchmark, yük testi veya üretim tavsiyesi değildir.", { seconds: wave.seconds })}{" "}
            {shownHit(sc) > 0 && t("Verinin önbelleğe uygunluğu senaryoya göre değişir; burada %{hit}.", { hit: Math.round(sc.cacheHit * 100) })}
          </p>
        </details>
      </div>

      {/* Bildirim */}
      <div className={styles.toastWrap} aria-live="polite" role="status">
        {run.notice && (
          <p className={`${styles.toast} ${styles[`toast_${run.notice.tone}`]}`}>
            {run.notice.tone !== "info" && <StatusIcon tone={run.notice.tone === "good" ? "ok" : "bad"} size={18} />}
            {run.notice.text}
            <button type="button" onClick={() => { dispatch({ type: "dismiss" }); focusSoon(NEXT_STEP); }} aria-label={t("Bildirimi kapat")}>
              ×
            </button>
          </p>
        )}
      </div>

      {tip && !drag?.moved && !dialogOpen && !talking && !(tip.id && tip.id === run.selection) && (!tip.id || byId(run.board, tip.id)) && (
        <HoverCard kind={tip.kind} rect={tip.rect} hit={hit} load={tip.id ? shownLoads?.loads[tip.id] : undefined} near={tip.id && !topo.idle.includes(tip.id) ? closeParts(shownLoads, t).get(tip.id) : undefined} missing={!tip.id && run.phase === "build" ? SPECS[tip.kind].cost - run.budget : undefined} />
      )}

      {/* Sürüklenen hayalet */}
      {drag?.moved && (
        <div className={styles.ghost} style={{ transform: `translate(${drag.x + 12}px, ${drag.y + 12}px)` }} aria-hidden>
          {drag.payload.type === "place" ? `${t(SPECS[drag.payload.kind].name)} · ${money(SPECS[drag.payload.kind].cost)}` : drag.payload.type === "move" ? t("Taşı: {name}", { name: label(run.board, drag.payload.id, t) }) : t("Bağla: {name} →", { name: label(run.board, drag.payload.from, t) })}
          {!drag.cell && ` · ${t("tahtaya bırak")}`}
        </div>
      )}

      {coach && (
        <Coach
          key={coach.step.id}
          line={coach.step}
          step={coach.index + 1}
          total={TUTORIAL_STEPS.length}
          onNext={coach.step.done ? undefined : () => setAcked((a) => [...a, coach.step.id])}
          onQuit={() => dispatch({ type: "menu" })}
        />
      )}
      {talking && <Narrator key={`${scene ?? run.waveIndex}-${answer}`} lines={sceneLines} choices={sceneChoices} quiz={scene !== "welcome" && !picked} note={checkpointNote} onClose={closeScene} />}

      {/* Kart seçimi */}
      {dialogOpen && (
        <div className={styles.cardOverlay}>
          <section className={styles.cards} role="dialog" aria-modal="true" aria-labelledby="card-title" aria-describedby="card-desc">
            <div className={styles.cardsHeading}>
              <span>
                {billOf(last)
                  ? t("DALGA {n} GEÇİLDİ · +{reward} BÜTÇE · −{bill} FATURA · BİR KART SEÇ", { n: run.waveIndex + 1, reward: money(wave.reward), bill: money(billOf(last)) })
                  : t("DALGA {n} GEÇİLDİ · +{reward} BÜTÇE · BİR KART SEÇ", { n: run.waveIndex + 1, reward: money(wave.reward) })}
              </span>
              <h2 id="card-title">{t("Sonraki dalgaya hazırlan")}</h2>
              <p id="card-desc">{t("Yalnız bir kart alabilirsin. Kartlar bedavadır; etkileri tahtana ve bütçene uygulanır. Önizleme, sıradaki dalganın tahminini şimdiki tahtanla karşılaştırır.")}</p>
            </div>
            {sc.waves[run.waveIndex + 1].event && <EventBanner id={sc.waves[run.waveIndex + 1].event!} label={t("SIRADAKİ: DALGA {n} · {requests} İSTEK", { n: run.waveIndex + 2, requests: sc.waves[run.waveIndex + 1].requests })} />}
            <div className={styles.cardGrid} style={{ "--n": run.offer.length } as React.CSSProperties}>
              {run.offer.map((card, i) => {
                const face = cardOf(card, sc.level);
                const own = sc.level?.cards.some((c) => c.id === card);
                return (
                <button ref={i === 0 ? firstCard : undefined} key={card} className={styles.card} style={{ "--cat": CATEGORY_COLOR[face.category], animationDelay: reducedMotion ? "0s" : `${i * 110}ms` } as React.CSSProperties} onClick={() => { dispatch({ type: "pick", card }); focusSoon(NEXT_STEP); }}>
                  <span className={styles.cardBand}>
                    <span className={styles.cardIcon} aria-hidden>
                      {face.icon}
                    </span>
                    <span>{upper(t(face.category), lang)}</span>
                    {own && <span className={styles.cardOwn}>{t("bölüme özel")}</span>}
                    <span className={styles.cardNum}>0{i + 1}</span>
                  </span>
                  <strong>{t(face.title)}</strong>
                  <span className={styles.benefit}>↗ {t(face.benefit)}</span>
                  <span className={styles.cost}>↘ {t(face.tradeoff)}</span>
                  <CardPreview run={run} card={card} />
                  <span className={styles.prereq}>{face.prerequisite === m("Yok") ? t("Önkoşul: Yok") : t("Önkoşul: {text}", { text: t(face.prerequisite) })}</span>
                  <span className={styles.pick}>{t("BU KARTI SEÇ →")}</span>
                </button>
                );
              })}
            </div>
          </section>
        </div>
      )}
    </main>
  );
}

/* ------------------------------------------------------------------ */
/* Olay, kart önizlemesi, oynatma sayacı                                */
/* ------------------------------------------------------------------ */

/** Tahtadaki trafik türleri: renk ve paket biçimi. */
function Legend({ kinds, prebuilt }: { kinds: LinkKind[]; /** Tahtada başlangıçtan kalan parça var. */ prebuilt: boolean }) {
  const t = useT();
  return (
    <ul className={styles.legend} aria-label={t("Bağlantı türleri")}>
      {kinds.map((k) => (
        <li key={k}>
          <svg viewBox="-13 -8 26 16" width={26} height={16} aria-hidden focusable="false">
            <path d="M-13 0H13" stroke={LINK_KIND[k].color} strokeWidth={3} />
            <path d={PACKET_PATH[LINK_KIND[k].shape]} fill={LINK_KIND[k].color} stroke="#fff" strokeWidth={3} paintOrder="stroke" />
          </svg>
          {t(LINK_KIND[k].label)}
        </li>
      ))}
      {prebuilt && (
        <li>
          <PrebuiltMark size={26} /> {t("Baştan beri burada")}
        </li>
      )}
    </ul>
  );
}

function EventBanner({ id, label: heading }: { id: EventId; label: string }) {
  const t = useT();
  const e = EVENTS[id];
  return (
    <aside className={`${styles.event} ${styles.eventCompact}`} aria-label={`${heading}: ${t(e.title)}`}>
      <span className={styles.eventIcon} aria-hidden>
        {e.icon}
      </span>
      <div>
        <p className={styles.eventHead}>
          <span>{heading}</span>
          <b>{t(e.title)}</b>
          <em>{t(e.topic)}</em>
        </p>
        <p>{t(e.effect)}</p>
        <p className={styles.eventCounter}>
          <b>{t("Karşı önlem:")}</b> {t(e.counter)}
        </p>
      </div>
    </aside>
  );
}

function CardPreview({ run, card }: { run: Run; card: Run["offer"][number] }) {
  const t = useT();
  const sc = scenarioOf(run);
  const after = reduceRun({ ...run, offer: [card] }, { type: "pick", card }, t);
  const before = forecastFor(run, run.waveIndex + 1, t);
  const then = forecastFor(after, run.waveIndex + 1, t);
  /** Kartın verdiği parça bağlanana kadar tahmini değiştirmez. */
  const part = sc.level?.cards.find((c) => c.id === card)?.grant?.part;
  const rows: [string, string, string, boolean][] = [];
  if (after.budget !== run.budget) rows.push([t("Bütçe"), money(run.budget), money(after.budget), true]);
  if (before && then) {
    if (then.latencyMs !== before.latencyMs) rows.push([t("Gecikme"), `${before.latencyMs} ms`, `${then.latencyMs} ms`, then.latencyMs < before.latencyMs]);
    if (Math.round(then.bottleneck.util * 100) !== Math.round(before.bottleneck.util * 100)) rows.push([t("En yoğun"), pct(before.bottleneck.util, t), pct(then.bottleneck.util, t), then.bottleneck.util < before.bottleneck.util]);
    if (then.errors !== before.errors) rows.push([t("Düşen"), String(before.errors), String(then.errors), then.errors < before.errors]);
    const [had, has] = [before.broken?.length ?? 0, then.broken?.length ?? 0];
    if (has !== had) rows.push([t("Hasar"), String(had), String(has), has < had]);
  }
  return (
    <span className={styles.preview}>
      <span className={styles.previewHead}>{t("SONRAKİ DALGA ÖNİZLEMESİ")}</span>
      {rows.length ? (
        rows.map(([k, a, b, good]) => (
          <span key={k} className={styles.previewRow}>
            <span>{k}</span>
            <span>
              {a} → <b className={good ? styles.good : styles.bad}>{b}</b>
            </span>
          </span>
        ))
      ) : (
        <span className={styles.previewNone}>{card === "freeServer" ? t("Sunucuyu bağlayınca kapasite eklenir.") : part ? t("Parçayı bağlayınca işe yarar.") : !before ? t("Mimari şu an geçersiz; önce hataları giderin.") : t("Şimdiki tahtada tahmini değiştirmez.")}</span>
      )}
    </span>
  );
}

/** Dalga sırasında karşılanan/düşen istekleri sayarak gösterir. */
function PlaybackCounter({ result, level, ms }: { result: WaveResult; level: LevelDef | undefined; ms: number }) {
  const t = useT();
  const damage = level ? (result.broken ?? []).map((i) => level.rules[i].damage) : [];
  const [progress, setProgress] = useState(0);
  useEffect(() => {
    let raf = 0;
    const t0 = performance.now();
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / ms);
      setProgress(k);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [ms]);
  return (
    <b className={styles.counter}>
      <span>{Math.round(result.served * progress)}</span> {t("karşılandı")}
      {result.errors > 0 && (
        <>
          {" · "}
          <span className={styles.bad}>{Math.round(result.errors * progress)}</span> {t("düştü")}
        </>
      )}
      {[...new Set(damage)].map((d) => (
        <span key={d} className={styles.counterDamage}>
          <DamageIcon kind={d} size={16} />
          <span className={styles.bad}>{damage.filter((x) => x === d).length}</span> {t(DAMAGE_WORD[d])}
        </span>
      ))}
      <small> {t("/ {requests} istek · tepe {peak}/sn", { requests: result.requests, peak: wholeRate(result.loads.client.load) })}</small>
    </b>
  );
}

/* ------------------------------------------------------------------ */
/* Bileşen ayrıntısı                                                     */
/* ------------------------------------------------------------------ */

export function Inspector({
  run,
  id,
  editable,
  forecastLoads,
  tool,
  onConnect,
  onDisconnect,
  onMove,
  onSell,
  onStartConnect,
  onDial,
  onClose,
}: {
  run: Run;
  id: string;
  editable: boolean;
  forecastLoads: WaveResult | null;
  tool: Tool;
  onConnect: (to: string) => void;
  onDisconnect: (from: string, to: string) => void;
  onMove: (at: Cell) => void;
  onSell: () => void;
  onStartConnect: () => void;
  onDial: (option: string) => void;
  onClose: () => void;
}) {
  const t = useT();
  const n = byId(run.board, id)!;
  const s = SPECS[n.kind];
  const { level } = scenarioOf(run);
  const dial = level?.dial;
  const load = forecastLoads?.loads[id];
  const passed = level && passedText(n.kind, run.board, forecastLoads, t);
  const outgoing = run.board.links.filter((l) => l.from === id);
  const incoming = run.board.links.filter((l) => l.to === id);
  const others = run.board.nodes.filter((m) => m.id !== id);
  const checks = others.map((m) => ({ m, c: canConnect(run.board, id, m.id, t) }));
  const valid = checks.filter((x) => x.c.ok);
  const invalid = checks.filter((x) => !x.c.ok);
  const canStart = SOURCE_ROLES.includes(s.role);
  const near = closeParts(forecastLoads, t).get(id);
  const state = load && loadState(n.kind, load, t);
  const shown = state && { ...state, tone: near ? ("close" as const) : state.tone };
  const linkName = (from: string, to: string) => t("{from} → {to} bağlantısını kaldır", { from: label(run.board, from, t), to: label(run.board, to, t) });
  return (
    <section className={`${styles.inspector} ${n.at[0] > 3 ? styles.inspectorLeft : ""}`} data-tour="inspector" aria-labelledby="inspect-title">
      <header>
        <IsoIcon kind={n.kind} led={near ? COLOR.close : heat(load?.util)} className={styles.tipArt} />
        <h2 id="inspect-title">{label(run.board, id, t)}</h2>
        <button type="button" onClick={onClose} aria-label={t("Kapat")}>
          ×
        </button>
      </header>
      {shown && (
        <p className={styles.statusLine}>
          {shown.tone && <StatusIcon tone={shown.tone} />}
          {shown.load} {shown.state && <b className={styles[`is_${shown.tone}`]}>{shown.state}</b>}
        </p>
      )}
      {shown?.full !== undefined && (
        <span className={styles.meterBig} aria-hidden>
          <i style={{ width: `${Math.min(100, shown.full * 100)}%`, background: near ? COLOR.close : heat(shown.full) }} />
        </span>
      )}
      {near && <p className={styles.closeNote}>{near}</p>}
      {isPrebuilt(run, n) && (
        <p className={styles.statusLine}>
          <PrebuiltMark /> {t("Baştan beri burada")}
        </p>
      )}
      {passed && <p>{passed}</p>}
      {dial?.on === n.kind && <DialSetting dial={dial} value={run.dial} editable={editable} forecast={forecastLoads} onChange={onDial} />}
      {outgoing.length + incoming.length > 0 && (
        <ul className={styles.linkList}>
          {[...incoming, ...outgoing].map((l) => (
            <li key={`${l.from}-${l.to}`}>
              <span>{l.from === id ? `→ ${label(run.board, l.to, t)}` : `← ${label(run.board, l.from, t)}`}</span>
              {editable && (
                <button type="button" onClick={() => onDisconnect(l.from, l.to)} aria-label={linkName(l.from, l.to)} title={t("Bağlantıyı kaldır")}>
                  ×
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {editable && canStart && (
        <>
          <h3 className={styles.subhead}>{t("Buradan bağla")}</h3>
          <div className={styles.targets}>
            {valid.map(({ m }) => (
              <button key={m.id} type="button" onClick={() => onConnect(m.id)}>
                → {label(run.board, m.id, t)}
              </button>
            ))}
            <button type="button" className={tool.type === "connect" ? styles.on : ""} onClick={onStartConnect}>
              {t("Haritada seç (B)")}
            </button>
          </div>
        </>
      )}
      {editable && n.kind !== "client" && (
        <button type="button" className={styles.sell} onClick={onSell}>
          {t("Sat (+{amount})", { amount: money(refundFor(run, id)) })}
        </button>
      )}
      <details className={styles.why}>
        <summary>{t("Ayrıntı")}</summary>
        <p>{shopSummary(n.kind, shownHit(scenarioOf(run), run.mods.cacheHit), t)}</p>
        {n.kind !== "client" && <p>{capacityText(n.kind, run.mods, t, !level && !load)}</p>}
        {load?.note && <p>{load.note}</p>}
        {editable && canStart && invalid.length > 0 && (
          <ul>
            {invalid.map(({ m, c }) => (
              <li key={m.id}>
                <b>{label(run.board, m.id, t)}:</b> {!c.ok && c.reason}
              </li>
            ))}
          </ul>
        )}
        {editable && n.kind !== "client" && (
          <div className={styles.pad} role="group" aria-label={t("Taşı")}>
            <button type="button" onClick={() => onMove([n.at[0], n.at[1] - 1])} aria-label={t("Yukarı taşı")} disabled={n.at[1] === 0}>
              ↑
            </button>
            <button type="button" onClick={() => onMove([n.at[0] - 1, n.at[1]])} aria-label={t("Sola taşı")} disabled={n.at[0] === 0}>
              ←
            </button>
            <button type="button" onClick={() => onMove([n.at[0] + 1, n.at[1]])} aria-label={t("Sağa taşı")} disabled={n.at[0] === BOARD.cols - 1}>
              →
            </button>
            <button type="button" onClick={() => onMove([n.at[0], n.at[1] + 1])} aria-label={t("Aşağı taşı")} disabled={n.at[1] === BOARD.rows - 1}>
              ↓
            </button>
          </div>
        )}
      </details>
    </section>
  );
}
