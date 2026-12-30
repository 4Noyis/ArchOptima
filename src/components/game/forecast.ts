import type { T } from "@/i18n/core";
import { scenarioOf, type Run } from "@/lib/game/run";
import { forecast, type WaveResult } from "@/lib/game/simulation";

/** Koşunun şimdiki tahtası, kartları ve ayarıyla bir dalganın tahmini. Arayüzde motorun tahminini çağıran tek yer. */
export function forecastFor(run: Run, waveIndex: number, t: T): WaveResult | null {
  const sc = scenarioOf(run);
  return forecast(run.board, sc.waves[waveIndex], run.mods, sc.latencyGoalMs, t);
}

/** Kıl payı tahminde dalgayı kaybettirecek olanı söyleyen cümle; başka tahminde null. */
export function closeText(f: WaveResult | null | undefined, t: T): string | null {
  const worst = f?.close;
  if (!worst) return null;
  if (worst.errors) return t("Kıl payı: yük biraz fazla gelirse {name} taşar ve dalga kaybedilir.", { name: worst.bottleneck.label });
  if (worst.broken?.length) return t("Kıl payı: yük biraz fazla gelirse dalga kaybedilir.");
  return t("Kıl payı: yük biraz fazla gelirse gecikme {ms} ms olur ve dalga kaybedilir.", { ms: worst.latencyMs });
}

/** Kıl payı tahminde tahtada işaretlenecek parçalar ve her birine ne olacağı. Yalnız gecikme aşılıyorsa en dolu parça işaretlenir. */
export function closeParts(f: WaveResult | null | undefined, t: T): ReadonlyMap<string, string> {
  const worst = f?.close;
  if (!worst || (!worst.errors && worst.broken?.length)) return new Map();
  if (!worst.errors) return new Map([[worst.bottleneck.id, t("kıl payı: yük biraz fazla gelirse gecikme hedefi aşılır")]]);
  return new Map(Object.keys(worst.loads).filter((id) => worst.loads[id].util > 1).map((id) => [id, t("kıl payı: yük biraz fazla gelirse taşar")]));
}
