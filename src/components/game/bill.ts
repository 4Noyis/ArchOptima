import type { T } from "@/i18n/core";
import { SPECS } from "@/lib/game/components";
import { scenarioOf, type Run } from "@/lib/game/run";
import type { WaveResult } from "@/lib/game/simulation";

/** Dalga geçilince kesilecek fatura (motorun sonucundan); yoksa 0. */
export const billOf = (r: (WaveResult & { bill?: number }) | null | undefined): number => r?.bill ?? 0;

/**
 * Dalga çubuğundaki fatura satırı: koşu bitene kadar sıradaki faturayı, bitince ödenen toplamı söyler.
 * Faturası olmayan bölümde ve fatura kesilmeyen son dalgada null.
 */
export function billText(run: Run, shown: WaveResult | null | undefined, playing: boolean, t: T): string | null {
  const { level, waves } = scenarioOf(run);
  const bill = level?.data.bill;
  if (!bill) return null;
  if (!playing && (run.phase === "won" || run.phase === "lost")) {
    const total = run.history.reduce((sum, r) => sum + (r.survived ? billOf(r) : 0), 0);
    return total ? t("Faturalar: −${total}, harcamaya dahil", { total }) : null;
  }
  if (run.waveIndex === waves.length - 1) return null;
  const name = t(SPECS[bill.kind].name);
  const amount = billOf(shown);
  if (amount) return t("Fatura: bu dalga geçilince −${amount} ({name})", { amount, name });
  return shown && run.board.nodes.some((n) => n.kind === bill.kind) ? t("Fatura: bu dalgadan sonra yok") : t("Fatura: {name} tahtadayken her dalgadan sonra kesilir", { name });
}
