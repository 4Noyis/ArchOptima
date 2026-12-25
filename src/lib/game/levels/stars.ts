import type { Run } from "../run";
import { scenarioOf } from "../run";
import { checkpointAfter } from "../story";
import type { RunFacts } from "./types";

export const factsOf = (run: Run): RunFacts => ({
  spent: run.spent,
  history: run.history,
  rightAnswers: Object.entries(run.answered).filter(([wave, choice]) => checkpointAfter(run.scenario, Number(wave))?.answers[choice]?.good).length,
  cards: run.picked,
  dial: run.dial,
  n: (kind) => run.board.nodes.filter((x) => x.kind === kind).length,
});

/** Koşunun üç yıldızı; yıldızı olmayan (eski) bölümde null. Kaybedilen koşu yıldız almaz. */
export function starsOf(run: Run): [boolean, boolean, boolean] | null {
  const stars = scenarioOf(run).level?.stars;
  if (!stars) return null;
  const won = run.phase === "won";
  const facts = factsOf(run);
  return [won, won && facts.spent <= stars.spent, won && stars.third.ok(facts)];
}
