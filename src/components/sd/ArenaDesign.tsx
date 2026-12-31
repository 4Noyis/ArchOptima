"use client";

import { useMemo } from "react";
import { useT } from "@/i18n/context";
import { LocaleLink } from "@/i18n/LocaleLink";
import type { SourceLink } from "@/lib/game/levels/sources";
import { scenarioById } from "@/lib/game/scenario";
import type { SdTool } from "@/lib/schema";
import { designFromBoard } from "@/lib/sd/from-arena";
import { draftKey, openBoard, useKeptBoard } from "./arenaBoard";
import { HEAD, SdWorkspace, type ArenaStart, type ResourceLite } from "./SdWorkspace";

/** Arenada kazanılan tahta, tasarım masasında. Tahta bu tarayıcıda durur; adresi başka yerde açan kişi arenaya yönlendirilir. */
export function ArenaDesign({ id, tools, resources, sources }: { id: string; tools: Record<string, SdTool>; resources: Record<string, ResourceLite>; sources: SourceLink[] }) {
  const t = useT();
  const raw = useKeptBoard(id);
  const arena = useMemo<ArenaStart | null>(() => {
    const sc = scenarioById(id);
    const kept = openBoard(raw ?? null, sc);
    return (
      kept && {
        id,
        draft: designFromBoard(sc, kept.board, kept.dial, t),
        about: (
          <>
            <p>{t(sc.blurb)}</p>
            <p className="text-ink-muted">{t("Bu, arenada bölümü kazandığınız tahtadır. Aynı işi yapan parçalar tek kartta durur; ×3, o parçadan üç tane olduğunu söyler.")}</p>
            <div>
              <h3 className={HEAD}>{t("Kaynaklar")}</h3>
              <ul className="space-y-2.5">
                {sources.map((s) => (
                  <li key={s.url}>
                    <a href={s.url} target="_blank" rel="noreferrer" className="link">
                      {s.title}
                    </a>
                    {s.by && <span className="block text-xs text-ink-muted">{s.by}</span>}
                  </li>
                ))}
              </ul>
            </div>
          </>
        ),
      }
    );
  }, [id, raw, sources, t]);

  if (raw === undefined) return <p className="py-10 text-on-mat-muted">{t("Tasarım yükleniyor…")}</p>;
  if (!arena)
    return (
      <div className="foam max-w-[62ch] rounded-sheet px-5 py-5 sm:px-7">
        <h2 className="text-2xl">{t("Bu bölümün tahtası burada yok")}</h2>
        <p className="mt-2">{t("Tahtalar yalnız kazanıldıkları tarayıcıda saklanır. Bölümü arenada kazanın, sonra kapanış ekranında “Tasarım masasında aç” düğmesine basın.")}</p>
        <LocaleLink href="/" className="cutter-button mt-4 inline-block px-5 py-2 font-condensed text-lg font-medium">
          {t("Arenaya git")}
        </LocaleLink>
      </div>
    );
  return <SdWorkspace template={null} arena={arena} tools={tools} resources={resources} storageKey={draftKey(id)} />;
}
