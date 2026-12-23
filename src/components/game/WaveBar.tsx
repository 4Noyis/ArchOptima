"use client";

import { useT } from "@/i18n/context";
import { label, type Topology } from "@/lib/game/board";
import { EVENTS } from "@/lib/game/events";
import { scenarioOf, type Run } from "@/lib/game/run";
import type { WaveResult } from "@/lib/game/simulation";
import { StatusIcon } from "./StatusIcon";
import styles from "./game.module.css";

/** Dalga kontrolü tek satırda: ne geliyor, tahmin tutuyor mu, başlat. Geri kalan her şey "Ayrıntı" altında. */
export default function WaveBar({ run, topo, forecast, playing, onStart, onShow }: { run: Run; topo: Topology; forecast: WaveResult | null; playing: boolean; onStart: () => void; onShow: (id: string) => void }) {
  const t = useT();
  const sc = scenarioOf(run);
  const wave = sc.waves[run.waveIndex];
  const event = wave.event ? EVENTS[wave.event] : null;
  const last = run.history.at(-1);
  /** Dalga sürerken tahminin yerini gerçek sonuç alır. */
  const shown = run.phase === "build" && !playing ? forecast : last;
  const building = run.phase === "build" && !playing;
  const issues = [...topo.issues].sort((a, b) => Number(b.level === "error") - Number(a.level === "error"));
  const error = issues.find((i) => i.level === "error");
  const slow = !!shown && shown.latencyMs >= sc.latencyGoalMs;
  const pct = (u: number) => t("%{n}", { n: Math.round(u * 100) });
  const good = forecast && !slow && !forecast.errors;
  return (
    <section className={styles.wave} data-tour="wavePanel" aria-label={t("Dalga kontrolü")}>
      {event && (
        <p className={styles.waveEvent} data-tour="event">
          <span aria-hidden>{event.icon}</span>
          <span>
            <b>{t(event.title)}</b>
            {t(event.effect)}
          </span>
        </p>
      )}
      <dl className={styles.gauges}>
        <div>
          <dt>{t("Gelen")}</dt>
          <dd>
            {Math.round(shown?.loads.client.load ?? (wave.requests / wave.seconds) * wave.spike)}
            <small>{t("istek/sn")}</small>
          </dd>
        </div>
        <div className={shown ? (slow ? styles.bad : styles.good) : ""}>
          <dt>
            {shown && <StatusIcon tone={slow ? "bad" : "ok"} size={12} />} {t("Gecikme")}
          </dt>
          <dd>
            {shown ? shown.latencyMs : "–"}
            <small>/ {sc.latencyGoalMs} ms</small>
          </dd>
        </div>
        <div className={shown ? (shown.errors ? styles.bad : styles.good) : ""}>
          <dt>
            {shown && <StatusIcon tone={shown.errors ? "bad" : "ok"} size={12} />} {t("Düşen")}
          </dt>
          <dd>{shown ? shown.errors : "–"}</dd>
        </div>
      </dl>
      <div className={styles.waveGo}>
        <button type="button" className={styles.primary} data-tour="start" onClick={onStart} aria-disabled={!building || !topo.valid} aria-describedby="run-why">
          {t("Dalgayı başlat")} <span aria-hidden>→</span>
        </button>
      </div>
      <p id="run-why" className={`${styles.waveSay} ${building && (error || !good) ? styles.bad : styles.good}`}>
        {building && <StatusIcon tone={error || !good ? "bad" : "ok"} />}
        {!building ? null : error ? (
          <>
            {error.text}{" "}
            {error.nodes[0] && (
              <button type="button" className={styles.backLink} onClick={() => onShow(error.nodes[0])}>
                {t("göster")}
              </button>
            )}
          </>
        ) : good ? (
          t("Hazır: bu dalga geçer görünüyor.")
        ) : forecast?.down.length && forecast.errors === forecast.requests ? (
          forecast.why
        ) : (
          forecast && t("Darboğaz: {name} ({pct})", { name: forecast.bottleneck.label, pct: pct(forecast.bottleneck.util) })
        )}
      </p>
      <details className={styles.waveMore}>
        <summary>{t("Ayrıntı")}</summary>
        <div>
          {event && (
            <p>
              <b>{t("Karşı önlem:")}</b> {t(event.counter)}
            </p>
          )}
          <p>{t("{n} istek · {seconds} sn · %{read} okuma · ödül {reward}", { n: wave.requests, seconds: wave.seconds, read: Math.round(wave.readShare * 100), reward: `$${wave.reward}` })}</p>
          {building && forecast && (
            <p>
              {t("Veritabanı: {reads} okuma, {writes} yazma /sn", { reads: forecast.dbReads, writes: forecast.writeDemand })}
              {forecast.botLoad > 0 && ` · ${t("Süzülmeyen bot: {n}/sn", { n: forecast.botLoad })}`}
              {forecast.down.length > 0 && ` · ${t("Arızalı")}: ${forecast.down.map((id) => label(run.board, id, t)).join(", ")}`}
            </p>
          )}
          {building && issues.filter((i) => i !== error).map((i) => (
            <p key={i.text} className={i.level === "error" ? styles.bad : ""}>
              {i.level === "error" ? "✕" : "!"} {i.text}
            </p>
          ))}
          {last && !playing && (
            <p>
              {t("Son dalga: {served}/{requests} karşılandı, {ms} ms.", { served: last.served, requests: last.requests, ms: last.latencyMs })} {last.why}
            </p>
          )}
          <p>{t("Kazanmak için 0 düşen istek ve < {ms} ms. Gerçek sonuç tahminden ±%2 sapabilir (tohum).", { ms: sc.latencyGoalMs })}</p>
        </div>
      </details>
    </section>
  );
}
