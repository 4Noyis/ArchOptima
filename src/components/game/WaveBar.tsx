"use client";

import { useT } from "@/i18n/context";
import { label, type Topology } from "@/lib/game/board";
import { EVENTS } from "@/lib/game/events";
import { dialParts } from "@/lib/game/levels/dial";
import { heldOf } from "@/lib/game/levels/engine";
import { starsOf } from "@/lib/game/levels/stars";
import { scenarioOf, type Run } from "@/lib/game/run";
import { classicReads, outlookOf, type WaveResult } from "@/lib/game/simulation";
import { billOf, billText } from "./bill";
import { BrokenRules, DAMAGE_WORD, DamageIcon } from "./Damage";
import { splitsReads, wholeRate } from "./levelInfo";
import { DialHint } from "./Dial";
import { closeText } from "./forecast";
import { Goals } from "./Stars";
import { StatusIcon, type Tone } from "./StatusIcon";
import styles from "./game.module.css";

/** Dalga kontrolü tek satırda: ne geliyor, tahmin tutuyor mu, başlat. Geri kalan her şey "Ayrıntı" altında. */
export default function WaveBar({ run, topo, forecast, playing, onStart, onShow, onDial }: { run: Run; topo: Topology; forecast: WaveResult | null; playing: boolean; onStart: () => void; onShow: (id: string) => void; /** Ayarın parçasını seçip seçeneklerine götürür. */ onDial: () => void }) {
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
  const { level } = sc;
  const facts = { n: wave.requests, seconds: wave.seconds, reward: `$${wave.reward}` };
  /** Bu dalgada tutmayan kurallar ve verdikleri zarar. */
  const broken = shown?.broken ?? [];
  const damage = level ? [...new Set(broken.map((i) => level.rules[i].damage))] : [];
  const bill = billText(run, shown, playing, t);
  /** Tahminin sözü; kurulum hatası varken ya da tahmin yokken kaybeder sayılır. */
  const outlook = error || !forecast ? "loses" : outlookOf(forecast);
  const worst = building ? forecast?.close : undefined;
  /** Göstergenin durumu: şimdiki değer tutmuyorsa kötü, yalnız en yüksek yükte tutmuyorsa kıl payı. */
  const gauge = (bad: boolean, badAtWorst: boolean | undefined): Tone => (bad ? "bad" : badAtWorst ? "close" : "ok");
  const mark = { ok: styles.good, close: styles.close, bad: styles.bad } as Record<Tone, string>;
  const latency = gauge(slow, worst && worst.latencyMs >= sc.latencyGoalMs);
  const dropped = gauge(!!shown?.errors, worst && worst.errors > 0);
  const harm = gauge(broken.length > 0, worst && !!worst.broken?.length);
  const say: Tone = outlook === "wins" ? "ok" : outlook === "close" ? "close" : "bad";
  /** Tahmini kaybettiren tek neden, henüz olmamış bir şey gibi söylenir; olup biteni anlatan `why` yalnız sonuçta yazar. */
  const losing = (f: WaveResult) => {
    const held = f.errors ? undefined : heldOf(f);
    if (held) return t("“{option}” ayarı her yanıtı {ms} ms bekletir: gecikme sınırı bu yüzden aşılır.", held);
    if (!f.errors && !slow) return t("Kapasite yetiyor, ama yukarıdaki eksik dalgayı kaybettirir.");
    if (f.down.length && f.errors === f.requests) return t("{name} bu dalgada çalışmayacak, yerini alacak parça da yok: bütün istekler düşer.", { name: f.bottleneck.label });
    return t("Darboğaz: {name} ({pct})", { name: f.bottleneck.label, pct: pct(f.bottleneck.util) });
  };
  const near = <span className={styles.srOnly}>{t("kıl payı")}</span>;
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
            {wholeRate(shown?.loads.client.load ?? (wave.requests / wave.seconds) * wave.spike)}
            <small>{t("istek/sn")}</small>
          </dd>
        </div>
        <div className={shown ? mark[latency] : ""}>
          <dt>
            {shown && <StatusIcon tone={latency} size={12} />} {t("Gecikme")} {latency === "close" && near}
          </dt>
          <dd>
            {shown ? shown.latencyMs : "–"}
            <small>/ {sc.latencyGoalMs} ms</small>
          </dd>
        </div>
        <div className={shown ? mark[dropped] : ""}>
          <dt>
            {shown && <StatusIcon tone={dropped} size={12} />} {t("Düşen")} {dropped === "close" && near}
          </dt>
          <dd>{shown ? shown.errors : "–"}</dd>
        </div>
        {!!level?.rules.length && (
          <div className={shown ? mark[harm] : ""}>
            <dt>
              {shown && (damage.length ? <DamageIcon kind={damage[0]} size={12} /> : <StatusIcon tone={harm} size={12} />)} {t("Hasar")} {harm === "close" && near}
            </dt>
            <dd>
              {shown ? broken.length : "–"}
              {damage.length > 0 && <small>{damage.map((d) => t(DAMAGE_WORD[d])).join(", ")}</small>}
            </dd>
          </div>
        )}
      </dl>
      <div className={styles.waveGo}>
        <button type="button" className={styles.primary} data-tour="start" data-next onClick={onStart} aria-disabled={!building || !topo.valid} aria-describedby="run-why">
          {t("Dalgayı başlat")} <span aria-hidden>→</span>
        </button>
      </div>
      {level && (
        <div className={styles.levelRow}>
          {level.dial && <DialHint dial={level.dial} value={run.dial} placed={run.board.nodes.some((n) => dialParts(level.dial!).includes(n.kind))} editable={building} onOpen={onDial} />}
          {bill && (
            <p className={styles.dialHint}>
              <svg viewBox="0 0 16 16" width={16} height={16} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden focusable="false">
                <path d="M3 1.5h10v13l-2.5-1.7L8 14.5l-2.5-1.7L3 14.5zM5.8 5.2h4.4M5.8 8.4h4.4" />
              </svg>
              <span>{bill}</span>
            </p>
          )}
          <Goals level={level} spent={run.spent} earned={run.phase === "won" && !playing ? (starsOf(run) ?? undefined) : undefined} />
        </div>
      )}
      {level && building && <BrokenRules level={level} broken={broken} text="hint" label={t("Bu dalga için eksikler")} />}
      <p id="run-why" className={`${styles.waveSay} ${building ? mark[say] : ""}`}>
        {building && <StatusIcon tone={say} />}
        {!building ? null : error ? (
          <>
            {error.text}{" "}
            {error.nodes[0] && (
              <button type="button" className={styles.backLink} onClick={() => onShow(error.nodes[0])}>
                {t("göster")}
              </button>
            )}
          </>
        ) : outlook === "wins" ? (
          t("Hazır: bu dalga geçer görünüyor.")
        ) : outlook === "close" ? (
          closeText(forecast, t)
        ) : (
          forecast && losing(forecast)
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
          <p>
            {splitsReads(level)
              ? t("{n} istek · {seconds} sn · %{read} okuma · ödül {reward}", { ...facts, read: Math.round((level ? wave.readShare : classicReads(wave.readShare)) * 100) })
              : t("{n} istek · {seconds} sn · ödül {reward}", facts)}
          </p>
          {building && forecast && (
            <p>
              {[
                splitsReads(level) && t("Veritabanı: {reads} okuma, {writes} yazma /sn", { reads: forecast.dbReads, writes: forecast.dbWrites }),
                forecast.botLoad > 0 && t("Süzülmeyen bot: {n}/sn", { n: forecast.botLoad }),
                forecast.down.length > 0 && `${t("Arızalı")}: ${forecast.down.map((id) => label(run.board, id, t)).join(", ")}`,
              ].filter(Boolean).join(" · ")}
            </p>
          )}
          {building && issues.filter((i) => i !== error).map((i) => (
            <p key={i.text} className={i.level === "error" ? styles.bad : ""}>
              {i.level === "error" ? "✕" : "!"} {i.text}
            </p>
          ))}
          {last && !playing && (
            <p>
              {t("Son dalga: {served}/{requests} karşılandı, {ms} ms.", { served: last.served, requests: last.requests, ms: last.latencyMs })} {last.survived && billOf(last) > 0 && `${t("Fatura: −${bill}.", { bill: billOf(last) })} `}
              {last.why}
            </p>
          )}
          <p>{t("Kazanmak için 0 düşen istek ve < {ms} ms. Gerçek yük tahminden en çok %2 sapar; “kıl payı” tahmin bu yüzden kaybedebilir.", { ms: sc.latencyGoalMs })}</p>
          {!!level?.rules.length && <p>{t("Hasar, bu dalgada tutmayan kuralların sayısıdır. Bir tanesi bile dalgayı kaybettirir.")}</p>}
        </div>
      </details>
    </section>
  );
}
