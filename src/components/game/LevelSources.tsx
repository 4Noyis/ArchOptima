"use client";

import { useT } from "@/i18n/context";
import type { LevelSources as Sources, SourceLink } from "@/lib/game/levels/sources";
import styles from "./sources.module.css";

/** İlk bakışta görünen kaynak sayısı; kalanı açılır listededir. */
const SHOWN = 3;

const List = ({ items }: { items: SourceLink[] }) => (
  <ul>
    {items.map((s) => (
      <li key={s.url}>
        <a href={s.url} target="_blank" rel="noreferrer">
          {s.title}
        </a>
        {s.by && <small>{s.by}</small>}
      </li>
    ))}
  </ul>
);

/** Bölüm bitince: mimarinin dayandığı kaynaklar, ayrıca okumadığımız ileri okuma. */
export function LevelSources({ read, further }: Sources) {
  const t = useT();
  const rest = read.slice(SHOWN);
  const more = rest.length + further.length;
  return (
    <section className={styles.sources} aria-labelledby="level-sources">
      <h3 id="level-sources">{t("Bu mimarinin kaynakları")}</h3>
      <List items={read.slice(0, SHOWN)} />
      {more > 0 && (
        <details>
          <summary>{t("{n} kaynak daha", { n: more })}</summary>
          {rest.length > 0 && <List items={rest} />}
          {further.length > 0 && (
            <>
              <p>{t("İleri okuma: bunları bu bölüm için okumadık ya da yalnız özetine baktık.")}</p>
              <List items={further} />
            </>
          )}
        </details>
      )}
    </section>
  );
}
