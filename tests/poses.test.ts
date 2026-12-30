/** Mimar'ın duruşları: her bölümün her sorusu aynı sahnelemeden geçer mi, çizimler yerinde mi? */
import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { SCENARIOS, TUTORIAL } from "../src/lib/game/scenario";
import { askLines, endLine, poseOf, replyLine, storyOf, type Quiz } from "../src/lib/game/story";

const all = [TUTORIAL, ...SCENARIOS];
const quizzes = all.flatMap((s) => {
  const story = storyOf(s.id);
  const list: [string, Quiz | undefined][] = [["giriş", story], ...(story.checkpoints ?? []).map((c): [string, Quiz] => [`${c.after}. dalga`, c]), ["kapanış", s.level?.debrief]];
  return list.flatMap(([name, quiz]) => (quiz ? [{ at: `${s.id} ${name}`, quiz }] : []));
});

describe("Mimar'ın duruşu", () => {
  it("giriş, dalga arası ve kapanış sorularının hepsinde soruyu sorarken düşünür", () => {
    for (const kind of ["giriş", "dalga", "kapanış"]) expect(quizzes.some((q) => q.at.endsWith(kind)), kind).toBe(true);
    for (const { at, quiz } of quizzes) {
      const lines = askLines(quiz);
      expect(lines.map((l) => l.text), at).toEqual(quiz.intro.map((l) => l.text));
      expect(poseOf(lines.at(-1)!), at).toBe(quiz.intro.at(-1)!.pose ?? "think");
      for (const l of lines.slice(0, -1)) if (l.mood === "worried") expect(poseOf(l), `${at}: ${l.text}`).toBe(quiz.intro.find((x) => x.text === l.text)!.pose ?? "stop");
    }
  });

  it("doğru cevaba sevinir, yanlış cevapta ve kaybedince omuz silker", () => {
    for (const { at, quiz } of quizzes) for (const a of quiz.answers) expect([replyLine(a).text, poseOf(replyLine(a))], at).toEqual([a.reply, a.good ? "cheer" : "shrug"]);
    for (const { id } of all) {
      const { won, lost } = storyOf(id);
      expect(endLine(id, true), id).toBe(won);
      expect([endLine(id, false).text, poseOf(endLine(id, false))], id).toEqual([lost.text, lost.pose ?? "shrug"]);
    }
  });

  it("her duruşun iki yöne bakan çizimi var", () => {
    const listed = [...fs.readFileSync("src/components/game/poses.ts", "utf8").matchAll(/assets\/poses\/([a-z]+-(?:left|right))\.webp/g)].map((x) => x[1]);
    const files = fs.readdirSync("src/components/game/assets/poses").map((f) => f.replace(".webp", ""));
    expect(files.sort()).toEqual([...listed].sort());
    expect(listed).toHaveLength(20);
  });
});
