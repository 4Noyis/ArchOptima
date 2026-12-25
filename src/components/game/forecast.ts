import type { T } from "@/i18n/core";
import { scenarioOf, type Run } from "@/lib/game/run";
import { forecast, type WaveResult } from "@/lib/game/simulation";

/** Koşunun şimdiki tahtası, kartları ve ayarıyla bir dalganın tahmini. Arayüzde motorun tahminini çağıran tek yer. */
export function forecastFor(run: Run, waveIndex: number, t: T): WaveResult | null {
  const sc = scenarioOf(run);
  return forecast(run.board, sc.waves[waveIndex], run.mods, sc.latencyGoalMs, t);
}
