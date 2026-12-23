"use client";

import Image from "next/image";
import { useState } from "react";
import { m, upper } from "@/i18n/core";
import { useI18n, useT } from "@/i18n/context";
import { EVENTS } from "@/lib/game/events";
import { peakRate } from "@/lib/game/simulation";
import { SCENARIOS, TIERS, TUTORIAL, type Scenario, type Tier } from "@/lib/game/scenario";
import avatar from "./assets/narrator.webp";
import styles from "./game.module.css";
import { useCleared } from "./progress";

/** Zorluk mavinin koyulaşmasıyla anlatılır; yeşil/sarı/kırmızı durumlara ayrılmıştır. */
const TIER_COLOR: Record<Tier, string> = { kolay: "#2f7fb8", orta: "#1f5fd0", zor: "#3a3fa6", uzman: "#16244a" };
const tierLabel = (t: Tier) => TIERS.find((x) => x.id === t)!.label;
const pad = (n: number) => String(n).padStart(2, "0");

/** Senaryo seçimi: kademelere göre gruplanmış, kolaydan zora sıralı kartlar. */
export default function ScenarioSelect({ current, onStart }: { current: string; onStart: (id: string) => void }) {
  const [filter, setFilter] = useState<Tier | "all">("all");
  const allCleared = useCleared();
  const cleared = new Set([...allCleared].filter((id) => id !== TUTORIAL.id));
  const t = useT();
  const recommended = SCENARIOS.find((s) => !cleared.has(s.id))?.id;
  const tiers = TIERS.filter((x) => filter === "all" || x.id === filter);

  return (
    <section className={styles.chapterSelect}>
      <div className={styles.spread}>
        <div>
          <p className={styles.eyebrow}>{t("SENARYO SEÇ · {n} SENARYO · {done} TAMAMLANDI", { n: SCENARIOS.length, done: cleared.size })}</p>
          <h1>
            {t("Sistemini kur.")}
            <br />
            <em>{t("Dalgaları karşıla.")}</em>
          </h1>
          <p className={styles.intro}>{t("Katalogdan HAProxy, sunucu, Redis ve veritabanı satın al; tahtaya yerleştir, bağla. Her dalgadan sonra bütçe kazanır ve üç karttan birini seçersin. Bir dalgada istek düşerse ya da gecikme hedefi aşılırsa koşu biter. Senaryolar kolaydan zora sıralı; önerilen sırayla ilerlemek en akıcı yoldur.")}</p>
        </div>

        <button type="button" className={styles.tutorialCard} onClick={() => onStart(TUTORIAL.id)}>
          <span className={styles.tutorialText}>
            <span className={styles.tutorialNo}>{t("BÖLÜM 0")}</span>
            <strong>{t(TUTORIAL.title)}</strong>
            <span>{t(TUTORIAL.blurb)}</span>
            <b>{allCleared.has(TUTORIAL.id) ? t("TEKRAR OYNA →") : t("BÖLÜME GİR →")}</b>
          </span>
          <Image src={avatar} alt="" width={150} />
        </button>
      </div>

      <div className={styles.tierTabs} role="group" aria-label={t("Zorluk kademesine göre süz")}>
        {[{ id: "all" as const, label: m("Tümü") }, ...TIERS].map((x) => (
          <button
            key={x.id}
            type="button"
            aria-pressed={filter === x.id}
            className={filter === x.id ? styles.tierOn : ""}
            style={x.id !== "all" ? ({ "--tier": TIER_COLOR[x.id] } as React.CSSProperties) : undefined}
            onClick={() => setFilter(x.id)}
          >
            {t(x.label)}
            <small>{x.id === "all" ? SCENARIOS.length : SCENARIOS.filter((s) => s.tier === x.id).length}</small>
          </button>
        ))}
      </div>

      {tiers.map((tier) => {
        const list = SCENARIOS.filter((s) => s.tier === tier.id);
        return (
          <section key={tier.id} className={styles.tierGroup} style={{ "--tier": TIER_COLOR[tier.id] } as React.CSSProperties} aria-labelledby={`tier-${tier.id}`}>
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
                  <ScenarioCard s={s} done={cleared.has(s.id)} recommended={s.id === recommended} last={s.id === current} tierSize={list.length} onStart={onStart} />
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

function ScenarioCard({ s, done, recommended, last, tierSize, onStart }: { s: Scenario; done: boolean; recommended: boolean; last: boolean; tierSize: number; onStart: (id: string) => void }) {
  const { lang, t } = useI18n();
  const num = SCENARIOS.indexOf(s) + 1;
  const peak = Math.round(Math.max(...s.waves.map((w) => peakRate(w, 1, true))));
  const write = Math.round((1 - Math.min(...s.waves.map((w) => w.readShare))) * 100);
  const difficulty = t("{tier}, kademe içinde {stars}/{size}", { tier: t(tierLabel(s.tier)), stars: s.stars, size: tierSize });
  const summary = t("{num}. {title}. Zorluk: {difficulty}. {waves} dalga, başlangıç bütçesi {budget} dolar, gecikme hedefi {ms} ms.", { num: pad(num), title: t(s.title), difficulty, waves: s.waves.length, budget: s.budget, ms: s.latencyGoalMs });
  return (
    <button
      type="button"
      className={`${styles.scenarioCard} ${recommended ? styles.scenarioNext : ""}`}
      onClick={() => onStart(s.id)}
      aria-label={[summary, done ? t("Tamamlandı.") : "", recommended ? t("Önerilen sıradaki senaryo.") : ""].filter(Boolean).join(" ")}
    >
      <span className={styles.scenarioTop}>
        <span className={styles.scenarioNum}>{pad(num)}</span>
        <span className={styles.tierBadge}>{upper(t(tierLabel(s.tier)), lang)}</span>
        <span className={styles.pips} aria-hidden>
          {Array.from({ length: tierSize }, (_, i) => (
            <i key={i} className={i < s.stars ? styles.pipOn : ""} />
          ))}
        </span>
        {done && <span className={styles.doneTag}>✓ {t("Tamamlandı")}</span>}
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
        <span>
          <b>{t("%{n}", { n: write })}</b> {t("yazma")}
        </span>
        <span>
          <b>{t("%{n}", { n: Math.round(s.cacheHit * 100) })}</b> {t("önbellek")}
        </span>
      </span>
      <span className={styles.scenarioEvents} aria-label={t("Dalga konuları: {topics}", { topics: s.waves.map((w) => t(EVENTS[w.event!].title)).join(", ") })}>
        {s.waves.map((w, i) => (
          <i key={i} title={t("Dalga {n}: {title}", { n: i + 1, title: t(EVENTS[w.event!].title) })}>
            {EVENTS[w.event!].icon}
          </i>
        ))}
      </span>
      <span className={styles.scenarioFocus}>{t("Odak: {focus}", { focus: t(s.focus) })}</span>
      <b className={styles.scenarioGo}>{done ? t("TEKRAR OYNA →") : t("BÖLÜME GİR →")}</b>
    </button>
  );
}
