import { describe, expect, it } from "vitest";
import en from "../src/i18n/en/story.json";
import { SCENARIOS, TUTORIAL } from "../src/lib/game/scenario";
import { NARRATOR_NAME, STORIES, storyOf, WELCOME, type Line, type TourTarget } from "../src/lib/game/story";

const dict: Record<string, string> = en;
const all = [TUTORIAL, ...SCENARIOS];
const linesOf = (id: string): Line[] => [...storyOf(id).intro, ...storyOf(id).answers.flatMap((a) => [{ text: a.text }, { text: a.reply }]), storyOf(id).won, storyOf(id).lost];
const every = [...WELCOME, ...all.flatMap((s) => linesOf(s.id))];

/** Metinde geçen sayılar: gecikme (ms), bütçe ($) ve dalga sayısı. */
const numbers = (text: string) => ({
  ms: [...text.matchAll(/(\d+)\s*ms\b/g)].map((x) => Number(x[1])),
  money: [...text.matchAll(/\$\s?(\d+)|(\d+)\s?\$/g)].map((x) => Number(x[1] ?? x[2])),
  waves: [...text.matchAll(/(\d+)[\s-](?:dalga|waves?\b)/gi)].map((x) => Number(x[1])),
});

describe("anlatıcı metinleri", () => {
  it("her senaryonun ve öğreticinin 3-4 satırlık girişi var", () => {
    expect(Object.keys(STORIES).sort()).toEqual(all.map((s) => s.id).sort());
    for (const s of all) {
      expect(storyOf(s.id).intro.length, s.id).toBeGreaterThanOrEqual(3);
      expect(storyOf(s.id).intro.length, s.id).toBeLessThanOrEqual(4);
    }
  });

  it("her soru üç cevaplı, biri doğru; sorulan hız son dalganın tepe hızıdır", () => {
    for (const s of all) {
      const { intro, answers } = storyOf(s.id);
      expect([answers.length, answers.filter((a) => a.good).length], s.id).toEqual([3, 1]);
      const last = s.waves.at(-1)!;
      const peak = (last.requests / last.seconds) * last.spike;
      for (const text of [intro[0].text, dict[intro[0].text]]) {
        const rate = Number(/(\d+) (?:istek|requests)/.exec(text)?.[1]);
        expect(Math.abs(rate / peak - 1), `${s.id}: ${rate} / ${peak}`).toBeLessThanOrEqual(0.05);
      }
    }
  });

  it("her satır iki dilde de 190 karakteri aşmaz", () => {
    for (const { text } of every) {
      expect(dict[text], text).toBeTruthy();
      expect(text.length, text).toBeLessThanOrEqual(190);
      expect(dict[text].length, dict[text]).toBeLessThanOrEqual(190);
    }
    expect(dict[NARRATOR_NAME]).toBeTruthy();
  });

  it("karşılama turu 7-9 satır ve tüm alanları gösterir", () => {
    expect(WELCOME.length).toBeGreaterThanOrEqual(7);
    expect(WELCOME.length).toBeLessThanOrEqual(9);
    const targets: TourTarget[] = ["catalog", "board", "budget", "event", "wavePanel", "start"];
    expect(WELCOME.flatMap((l) => (l.target ? [l.target] : []))).toEqual(targets);
  });

  it("hikâyedeki sayılar senaryo verisiyle aynı", () => {
    for (const s of all) {
      for (const lang of [(x: string) => x, (x: string) => dict[x]]) {
        const found = numbers(storyOf(s.id).intro.map((l) => lang(l.text)).join(" "));
        expect(found, s.id).toEqual({ ms: [s.latencyGoalMs], money: [s.budget], waves: [s.waves.length] });
        for (const l of [storyOf(s.id).won, storyOf(s.id).lost]) expect(numbers(lang(l.text)), s.id).toEqual({ ms: [], money: [], waves: [] });
      }
    }
  });
});
