"use client";

import Image from "next/image";
import { useState } from "react";
import { m, mAll } from "@/i18n/core";
import { useT } from "@/i18n/context";
import { SPECS } from "@/lib/game/components";
import { EVENTS } from "@/lib/game/events";
import type { Track } from "@/lib/game/levels/types";
import { classicReads, peakRate } from "@/lib/game/simulation";
import { SCENARIOS, TIERS, TUTORIAL, type Scenario, type Tier } from "@/lib/game/scenario";
import { TIER_COLOR } from "./colors";
import { POSES } from "./poses";
import styles from "./game.module.css";
import { newTools, shownHit, splitsReads, trackOf, wholeRate } from "./levelInfo";
import { starCount, useBestStars, useCleared, type StarRow } from "./progress";
import { goalsOf, Star } from "./Stars";
import { StatusIcon } from "./StatusIcon";

const tierVars = (t: Tier) => ({ "--tier": TIER_COLOR[t].fill, "--tier-text": TIER_COLOR[t].text }) as React.CSSProperties;
const tierLabel = (t: Tier) => TIERS.find((x) => x.id === t)!.label;
const pad = (n: number) => String(n).padStart(2, "0");

const TRACKS: { id: Track; label: string }[] = mAll<{ id: Track; label: string }[]>([
  { id: "foundations", label: "Temeller" },
  { id: "messaging", label: "Mesajlaşma" },
  { id: "media", label: "Medya ve dosya" },
  { id: "data", label: "Veri ve arama" },
  { id: "money", label: "Para ve sipariş" },
  { id: "infra", label: "Altyapı ve yayın" },
  { id: "location", label: "Konum" },
]);
/** Henüz bölümü olmayan konu süzgeçte görünmez. */
const SHOWN_TRACKS = TRACKS.filter((x) => SCENARIOS.some((s) => trackOf(s) === x.id));

/** Senaryo seçimi: kademelere göre gruplanmış, kolaydan zora sıralı kartlar. */
export default function ScenarioSelect({ current, onStart }: { current: string; onStart: (id: string) => void }) {
  const [filter, setFilter] = useState<Tier | "all">("all");
  const [track, setTrack] = useState<Track | "all">("all");
  const best = useBestStars();
  const allCleared = useCleared();
  const cleared = new Set([...allCleared].filter((id) => id !== TUTORIAL.id));
  const t = useT();
  /** Sarı düğme tek: önce öğretici; o ya da herhangi bir senaryo bitince önerilen senaryo. */
  const learned = allCleared.has(TUTORIAL.id) || cleared.size > 0;
  const recommended = SCENARIOS.find((s) => !cleared.has(s.id))?.id;
  const inTrack = SCENARIOS.filter((s) => track === "all" || trackOf(s) === track);
  const inTier = SCENARIOS.filter((s) => filter === "all" || s.tier === filter);
  const tiers = TIERS.filter((x) => (filter === "all" || x.id === filter) && inTrack.some((s) => s.tier === x.id));

  return (
    <section className={styles.chapterSelect}>
      <div className={styles.spread}>
        <div>
          <h1>
            {t("Sistemini kur.")}
            <br />
            {t("Dalgaları karşıla.")}
          </h1>
          <p className={styles.eyebrow}>{t("{n} senaryodan {done} tamam", { n: SCENARIOS.length, done: cleared.size })}</p>
          <p className={styles.intro}>{t("Katalogdan parça al, tahtaya yerleştir, bağla. Her senaryo başka bir sistem ister; kataloğu da ona göre değişir. Her dalgadan sonra bütçe kazanır ve bir kart seçersin. İstek düşerse, cevap gecikirse ya da senaryonun bir kuralı tutmazsa koşu biter. Senaryolar kolaydan zora sıralı; önerilen sırayla ilerlemek en akıcı yoldur.")}</p>
        </div>

        <button type="button" className={styles.tutorialCard} onClick={() => onStart(TUTORIAL.id)}>
          <span className={styles.tutorialText}>
            <span className={styles.tutorialNo}>{t("Bölüm 0")}</span>
            <strong>{t(TUTORIAL.title)}</strong>
            <span>{t(TUTORIAL.blurb)}</span>
            <b className={learned ? styles.go : styles.goNext}>{allCleared.has(TUTORIAL.id) ? t("Tekrar oyna") : t("Bölüme gir")}</b>
          </span>
          <Image src={POSES.wave.right} alt="" width={150} />
        </button>
      </div>

      <div className={styles.tierTabs} role="group" aria-label={t("Zorluk kademesine göre süz")}>
        {[{ id: "all" as const, label: m("Tümü") }, ...TIERS].map((x) => (
          <button
            key={x.id}
            type="button"
            aria-pressed={filter === x.id}
            className={filter === x.id ? styles.tierOn : ""}
            onClick={() => setFilter(x.id)}
          >
            {t(x.label)}
            <small>{x.id === "all" ? inTrack.length : inTrack.filter((s) => s.tier === x.id).length}</small>
          </button>
        ))}
      </div>
      <div className={`${styles.tierTabs} ${styles.trackTabs}`} role="group" aria-label={t("Konuya göre süz")}>
        {[{ id: "all" as const, label: m("Her konu") }, ...SHOWN_TRACKS].map((x) => (
          <button key={x.id} type="button" aria-pressed={track === x.id} className={track === x.id ? styles.tierOn : ""} onClick={() => setTrack(x.id)}>
            {t(x.label)}
            <small>{x.id === "all" ? inTier.length : inTier.filter((s) => trackOf(s) === x.id).length}</small>
          </button>
        ))}
      </div>
      {!tiers.length && (
        <p className={styles.noLevels} role="status">
          {t("Bu kademede bu konudan senaryo yok.")}{" "}
          <button
            type="button"
            className={styles.backLink}
            onClick={() => {
              setFilter("all");
              setTrack("all");
            }}
          >
            {t("Hepsini göster")}
          </button>
        </p>
      )}

      {tiers.map((tier) => {
        const list = inTrack.filter((s) => s.tier === tier.id);
        const tierSize = SCENARIOS.filter((s) => s.tier === tier.id).length;
        return (
          <section key={tier.id} className={styles.tierGroup} style={tierVars(tier.id)} aria-labelledby={`tier-${tier.id}`}>
            <header>
              <h2 id={`tier-${tier.id}`}>
                <span className={styles.tierDot} aria-hidden />
                {t(tier.label)}
              </h2>
              <p>{t(tier.hint)}</p>
            </header>
            <ul className={styles.scenarioGrid}>
              {list.map((s) => (
                <li key={s.id}>
                  <ScenarioCard s={s} done={cleared.has(s.id)} recommended={s.id === recommended} last={s.id === current} tierSize={tierSize} best={best[s.id]} next={learned && s.id === recommended} onStart={onStart} />
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      <p className={styles.note}>{t("Aynı tohum aynı dalgaları ve kart tekliflerini üretir. Tamamlanan senaryolar yalnız bu tarayıcıda saklanır. Tüm kapasite, gecikme ve fiyatlar oyun varsayımıdır; gerçek benchmark değildir.")}</p>
    </section>
  );
}

function ScenarioCard({ s, done, recommended, last, tierSize, best, next, onStart }: { s: Scenario; done: boolean; recommended: boolean; last: boolean; tierSize: number; best: StarRow | undefined; /** Ekrandaki sıradaki adım bu kart mı? */ next: boolean; onStart: (id: string) => void }) {
  const t = useT();
  /** Yıldızlardan önce kazanılmış bölümün ilk yıldızı sayılır: o yıldız kazanmanın kendisidir. */
  const stars: StarRow = best ?? [done, false, false];
  const fresh = newTools(s).map((k) => t(SPECS[k].short));
  const num = SCENARIOS.indexOf(s) + 1;
  const peak = wholeRate(Math.max(...s.waves.map((w) => peakRate(w, 1, true))));
  const write = Math.round((1 - Math.min(...s.waves.map((w) => (s.level ? w.readShare : classicReads(w.readShare))))) * 100);
  const hit = shownHit(s);
  const difficulty = t("{tier}, kademe içinde {stars}/{size}", { tier: t(tierLabel(s.tier)), stars: s.stars, size: tierSize });
  const summary = t("{num}. {title}. Zorluk: {difficulty}. {waves} dalga, başlangıç bütçesi {budget} dolar, gecikme hedefi {ms} ms.", { num: pad(num), title: t(s.title), difficulty, waves: s.waves.length, budget: s.budget, ms: s.latencyGoalMs });
  return (
    <button
      type="button"
      className={`${styles.scenarioCard} ${recommended ? styles.scenarioNext : ""}`}
      onClick={() => onStart(s.id)}
      aria-label={[
        summary,
        done ? t("Tamamlandı.") : "",
        recommended ? t("Önerilen sıradaki senaryo.") : "",
        s.level ? t("Hedefler: {goals}. En iyi sonuç {n}/3 yıldız.", { goals: goalsOf(s.level, t).join(", "), n: starCount(stars) }) : "",
        fresh.length ? t("Katalogda yeni: {tools}.", { tools: fresh.join(", ") }) : "",
      ].filter(Boolean).join(" ")}
    >
      <span className={styles.scenarioTop}>
        <span className={styles.scenarioNum}>{pad(num)}</span>
        <span className={styles.tierBadge}>{t(tierLabel(s.tier))}</span>
        <span className={styles.pips} aria-hidden>
          {Array.from({ length: tierSize }, (_, i) => (
            <i key={i} className={i < s.stars ? styles.pipOn : ""} />
          ))}
        </span>
        {done && <span className={styles.doneTag}>
            <StatusIcon tone="ok" size={13} /> {t("Tamamlandı")}
          </span>}
        {!done && recommended && <span className={styles.nextTag}>{t("Önerilen")}</span>}
        {!done && !recommended && last && <span className={styles.lastTag}>{t("Son oynanan")}</span>}
      </span>
      <strong>{t(s.title)}</strong>
      <span className={styles.scenarioBlurb}>{t(s.blurb)}</span>
      <span className={styles.scenarioStats}>
        <span>
          <b>{s.waves.length}</b> {t("dalga")}
        </span>
        <span>
          <b>{peak}</b> {t("tepe istek/sn")}
        </span>
        <span>
          <b>${s.budget}</b> {t("bütçe")}
        </span>
        <span>
          <b>&lt; {s.latencyGoalMs}</b> ms
        </span>
        {splitsReads(s.level) && (
          <span>
            <b>{t("%{n}", { n: write })}</b> {t("yazma")}
          </span>
        )}
        {hit > 0 && (
          <span>
            <b>{t("%{n}", { n: Math.round(hit * 100) })}</b> {t("önbellek")}
          </span>
        )}
      </span>
      <span className={styles.scenarioEvents} aria-label={t("Dalga konuları: {topics}", { topics: s.waves.map((w) => t(EVENTS[w.event!].title)).join(", ") })}>
        {s.waves.map((w, i) => (
          <i key={i} title={t("Dalga {n}: {title}", { n: i + 1, title: t(EVENTS[w.event!].title) })}>
            {EVENTS[w.event!].icon}
          </i>
        ))}
      </span>
      <span className={styles.scenarioFocus}>{t("Odak: {focus}", { focus: t(s.focus) })}</span>
      {fresh.length > 0 && (
        <span className={styles.scenarioNew}>
          <b>{t("Katalogda yeni")}</b>
          {fresh.map((x) => (
            <i key={x}>{x}</i>
          ))}
        </span>
      )}
      {s.level && (
        <span className={`${styles.goals} ${styles.goalsList}`}>
          {goalsOf(s.level, t).map((goal, i) => (
            <span key={i} className={stars[i] ? styles.goalDone : ""}>
              <Star on={stars[i]} />
              {goal}
            </span>
          ))}
        </span>
      )}
      <b className={next ? styles.goNext : styles.go}>{done ? t("Tekrar oyna") : t("Bölüme gir")}</b>
    </button>
  );
}
