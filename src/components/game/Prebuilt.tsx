import type { GNode } from "@/lib/game/board";
import { scenarioOf, type Run } from "@/lib/game/run";
import type { ViewProps } from "./shared";

/** 2B ve 3B tahtanın ortak girdisi: `prebuilt`, bölüm başında tahtada duran parçalar. */
export type BoardProps = ViewProps & { prebuilt: ReadonlySet<string> };

/** Bölüm başında tahtada duran parça mı? Bedavadır ve ilk dalgadan öncedir; satılıp yeniden alınan parça artık oyuncunundur. */
export const isPrebuilt = (run: Run, n: GNode) => !!scenarioOf(run).level?.data.prebuilt?.[n.kind] && n.paid === 0 && n.boughtWave === 0;

/** Başlangıçtan kalan parçanın işareti: raptiye. */
export function PrebuiltMark({ size = 14 }: { size?: number }) {
  return (
    <svg viewBox="0 0 16 16" width={size} height={Math.min(size, 16)} style={{ flex: "none" }} fill="currentColor" stroke="currentColor" strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden focusable="false">
      <path d="M8 10.5V15" />
      <path d="M5.5 1h5l-.8 4.6 2.6 2.2v1.9H3.7V7.8l2.6-2.2z" />
    </svg>
  );
}
