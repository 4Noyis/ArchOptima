/**
 * Oyun koşusu: tek durum kaynağı. 2D/3D görünüm, seçim, tahta, bütçe, dalga ve kartlar buradadır.
 * Görünüm değiştirmek yalnız `view` alanını değiştirir; ilerleme ve seçim korunur.
 */
import { tTr, type T } from "@/i18n/core";
import { analyze, byId, canConnect, canOccupy, CLIENT_ID, freeCell, label, nextId, type Board, type Cell } from "./board";
import { applyMods, cardOf, cardOffer, eligibleCards, grantOf, type CardId } from "./cards";
import { SPECS, type ComponentKind } from "./components";
import { startBoard } from "./levels/wiring";
import { catalogOf, isScenario, scenarioById, URL_SHORTENER, type Scenario } from "./scenario";
import { baseMods, simulate, type Mods, type WaveResult } from "./simulation";
import { CHECKPOINT_REWARD, checkpointAfter } from "./story";

/** `question`: dalga geçildi, kartlardan önce dalga arası soru bekliyor. */
export type Phase = "select" | "build" | "question" | "cards" | "lost" | "won";
export type View = "2d" | "3d";
export type Notice = { tone: "error" | "info" | "good"; text: string } | null;
export type Run = {
  phase: Phase;
  /** Seçili senaryonun kimliği. */
  scenario: string;
  seed: number;
  waveIndex: number;
  /** Kalan bütçe. */
  budget: number;
  /** Toplam harcama (satış iadeleri düşülmüş). */
  spent: number;
  earned: number;
  board: Board;
  mods: Mods;
  history: WaveResult[];
  /** Her dalganın sınandığı tahta ve değiştiriciler: dil değişince sonuç metinleri bunlardan yeniden üretilir. */
  tested: { board: Board; mods: Mods }[];
  /** Dalga arası sorulara verilen ilk cevap: dalga sırası → seçenek sırası. Ödül yalnız ona göre verilir. */
  answered: Record<number, number>;
  /** Bölüm ayarının seçili seçeneği (level.dial.options[].id); ayar yoksa "". */
  dial: string;
  offer: CardId[];
  picked: CardId[];
  selection: string | null;
  view: View;
  notice: Notice;
};

export const newRun = (seed = 1, view: View = "2d", scenarioId: string = URL_SHORTENER.id): Run => {
  const sc = scenarioById(scenarioId);
  const dial = sc.level?.dial?.initial ?? "";
  return {
    phase: "select", scenario: sc.id, seed, waveIndex: 0, budget: sc.budget, spent: 0, earned: 0, board: startBoard(sc.level),
    mods: { ...baseMods(sc.cacheHit), ...(sc.level ? { edgeShare: sc.level.data.edgeShare, dial, cards: [] } : {}) },
    history: [], tested: [], answered: {}, dial, offer: [], picked: [], selection: null, view, notice: null,
  };
};

/** Koşunun senaryosu. */
export const scenarioOf = (run: Run): Scenario => scenarioById(run.scenario);

export type Action =
  /** Tohumu arayüz seçer (newSeed); verilmezse koşununki kalır. */
  | { type: "start"; scenario?: string; seed?: number }
  | { type: "place"; kind: ComponentKind; at?: Cell }
  | { type: "move"; id: string; at: Cell }
  | { type: "remove"; id: string }
  | { type: "connect"; from: string; to: string }
  | { type: "disconnect"; from: string; to: string }
  | { type: "select"; id: string | null }
  | { type: "setView"; view: View }
  | { type: "dismiss" }
  | { type: "notify"; tone: "error" | "info" | "good"; text: string }
  | { type: "test" }
  /** Dalga arası soruya cevap. Yalnız ilk cevap sayılır; oyuncu öğrenmek için yeniden deneyebilir. */
  | { type: "answer"; choice: number }
  /** Bölüm ayarını değiştir (yalnız kurulumda, ayarın parçası tahtadayken; bedava). */
  | { type: "dial"; option: string }
  /** Sorudan kartlara geç; cevap vermeden de geçilebilir. */
  | { type: "continue" }
  | { type: "pick"; card: CardId }
  | { type: "restart"; seed?: number }
  /** Senaryo seçim ekranına dön (görünüm ve son senaryo korunur). */
  | { type: "menu" }
  /** Dil değişiminde sayfa yeniden yüklenir; koşu buradan geri kurulur. */
  | { type: "restore"; run: Run };

/** Satışta geri dönen tutar: bu kurulum turunda alındıysa tamamı, önceki turlardan kaldıysa yarısı. */
export const refundFor = (run: Run, id: string) => {
  const n = byId(run.board, id);
  if (!n) return 0;
  return n.boughtWave === run.waveIndex ? n.paid : Math.floor(n.paid / 2);
};

/** Bütçe yetiyor mu? Yetmiyorsa neden. */
export function affordable(run: Run, kind: ComponentKind, t: T = tTr): { ok: true } | { ok: false; reason: string } {
  const cost = SPECS[kind].cost;
  if (cost > run.budget) return { ok: false, reason: t("Bütçe yetersiz: {name} ${cost}, kalan ${budget}. ${missing} eksik.", { name: t(SPECS[kind].name), cost, budget: run.budget, missing: cost - run.budget }) };
  return { ok: true };
}

const blocked = (run: Run, text: string): Run => ({ ...run, notice: { tone: "error", text } });
const editable = (run: Run) => run.phase === "build";

const PHASES: Phase[] = ["select", "build", "question", "cards", "lost", "won"];

/** Taşınan koşuyu doğrular ve sonuç metinlerini etkin dilde yeniden üretir; tanınmayan kayıt yok sayılır. */
function restored(current: Run, saved: Run, t: T): Run {
  try {
    if (!isScenario(saved.scenario) || !PHASES.includes(saved.phase) || saved.tested.length !== saved.history.length) return current;
    const sc = scenarioById(saved.scenario);
    if (saved.board.level !== sc.level?.id) return current; // koşu, bölümün eski haliyle başlamış
    const history = saved.tested.map((x, i) => simulate(x.board, sc.waves[i], saved.seed, x.mods, { latencyGoalMs: sc.latencyGoalMs }, t));
    return { ...saved, history, notice: null };
  } catch {
    return current;
  }
}

/** `lang` sayı olabilir: `actions.reduce(reduceRun, run)` üçüncü argüman olarak sıra numarası geçer. */
export function reduceRun(run: Run, action: Action, lang: T | number = tTr): Run {
  const t = typeof lang === "function" ? lang : tTr;
  switch (action.type) {
    case "restore":
      return restored(run, action.run, t);
    case "restart":
      return { ...newRun(action.seed ?? run.seed, run.view, run.scenario), phase: "build" };
    case "menu":
      return newRun(run.seed, run.view, run.scenario);
    case "start":
      return run.phase === "select" ? { ...newRun(action.seed ?? run.seed, run.view, action.scenario ?? run.scenario), phase: "build" } : run;
    case "select":
      if (action.id !== null && !byId(run.board, action.id)) return run;
      return { ...run, selection: action.id };
    case "setView":
      return { ...run, view: action.view };
    case "dismiss":
      return { ...run, notice: null };
    case "notify":
      return { ...run, notice: { tone: action.tone, text: action.text } };
    case "place": {
      if (!editable(run)) return blocked(run, t("Bileşenler yalnız kurulum aşamasında yerleştirilir."));
      const spec = SPECS[action.kind];
      if (!spec || !catalogOf(scenarioOf(run)).includes(action.kind)) return blocked(run, t("Bu bileşen katalogda yok."));
      const money = affordable(run, action.kind, t);
      if (!money.ok) return blocked(run, money.reason);
      const at = action.at ?? freeCell(run.board, spec.home);
      if (!at) return blocked(run, t("Tahtada boş hücre kalmadı; önce bir bileşen satın."));
      const cell = canOccupy(run.board, at, undefined, t);
      if (!cell.ok) return blocked(run, cell.reason);
      const id = nextId(run.board, action.kind);
      const board: Board = { ...run.board, nodes: [...run.board.nodes, { id, kind: action.kind, at, boughtWave: run.waveIndex, paid: spec.cost }] };
      return { ...run, board, budget: run.budget - spec.cost, spent: run.spent + spec.cost, notice: { tone: "good", text: t("{name} yerleştirildi (−${cost}). Şimdi bağlantılarını kurun.", { name: label(board, id, t), cost: spec.cost }) } };
    }
    case "move": {
      if (!editable(run)) return blocked(run, t("Bileşenler yalnız kurulum aşamasında taşınır."));
      const n = byId(run.board, action.id);
      if (!n) return run;
      if (n.id === CLIENT_ID) return blocked(run, t("İstemciler sabittir; trafik hep tahtanın solundan girer."));
      const cell = canOccupy(run.board, action.at, n.id, t);
      if (!cell.ok) return blocked(run, cell.reason);
      const nodes = run.board.nodes.map((m) => (m.id === n.id ? { ...m, at: [...action.at] as Cell } : m));
      return { ...run, board: { ...run.board, nodes }, notice: null };
    }
    case "remove": {
      if (!editable(run)) return blocked(run, t("Bileşenler yalnız kurulum aşamasında satılır."));
      const n = byId(run.board, action.id);
      if (!n) return run;
      if (n.id === CLIENT_ID) return blocked(run, t("İstemciler kaldırılamaz."));
      const refund = refundFor(run, n.id);
      const name = label(run.board, n.id, t);
      const board: Board = { ...run.board, nodes: run.board.nodes.filter((m) => m.id !== n.id), links: run.board.links.filter((l) => l.from !== n.id && l.to !== n.id) };
      return { ...run, board, budget: run.budget + refund, spent: run.spent - refund, selection: run.selection === n.id ? null : run.selection, notice: { tone: "info", text: [t("{name} satıldı (+${refund}).", { name, refund }), refund < n.paid ? t("Önceki turlarda alınan bileşenler yarı fiyatına satılır.") : ""].filter(Boolean).join(" ") } };
    }
    case "connect": {
      if (!editable(run)) return blocked(run, t("Bağlantılar yalnız kurulum aşamasında değişir."));
      const ok = canConnect(run.board, action.from, action.to, t);
      if (!ok.ok) return blocked(run, ok.reason);
      const board = { ...run.board, links: [...run.board.links, { from: action.from, to: action.to }] };
      return { ...run, board, notice: { tone: "good", text: t("{from} → {to} bağlandı.", { from: label(board, action.from, t), to: label(board, action.to, t) }) } };
    }
    case "disconnect": {
      if (!editable(run)) return blocked(run, t("Bağlantılar yalnız kurulum aşamasında değişir."));
      const links = run.board.links.filter((l) => !(l.from === action.from && l.to === action.to));
      if (links.length === run.board.links.length) return run;
      return { ...run, board: { ...run.board, links }, notice: { tone: "info", text: t("{from} → {to} bağlantısı kaldırıldı.", { from: label(run.board, action.from, t), to: label(run.board, action.to, t) }) } };
    }
    case "test": {
      if (run.phase !== "build") return run;
      const topo = analyze(run.board, t);
      if (!topo.valid) return blocked(run, t("Dalga başlatılamadı: {errors}", { errors: topo.issues.filter((i) => i.level === "error").map((i) => i.text).join(" ") }));
      const sc = scenarioOf(run);
      const wave = sc.waves[run.waveIndex];
      const result = simulate(run.board, wave, run.seed, run.mods, { topology: topo, latencyGoalMs: sc.latencyGoalMs }, t);
      const history = [...run.history, result];
      const tested = [...run.tested, { board: run.board, mods: run.mods }];
      if (!result.survived) return { ...run, phase: "lost", history, tested, notice: { tone: "error", text: result.why } };
      if (run.waveIndex === sc.waves.length - 1) return { ...run, phase: "won", history, tested, notice: { tone: "good", text: result.why } };
      const bill = Math.min(result.bill ?? 0, run.budget + wave.reward);
      const budget = run.budget + wave.reward - bill;
      const text = [t("{why} Ödül: +${reward}.", { why: result.why, reward: wave.reward }), bill ? t("Fatura: −${bill}.", { bill }) : ""].filter(Boolean).join(" ");
      return { ...run, phase: checkpointAfter(sc.id, run.waveIndex) ? "question" : "cards", history, tested, budget, spent: run.spent + bill, earned: run.earned + wave.reward, offer: cardOffer(run.board, run.picked, run.waveIndex, run.seed), notice: { tone: "good", text } };
    }
    case "answer": {
      const chosen = run.phase === "question" ? checkpointAfter(run.scenario, run.waveIndex)?.answers[action.choice] : undefined;
      if (!chosen || run.waveIndex in run.answered) return run;
      const reward = chosen.good ? CHECKPOINT_REWARD : 0;
      return { ...run, answered: { ...run.answered, [run.waveIndex]: action.choice }, budget: run.budget + reward, earned: run.earned + reward };
    }
    case "dial": {
      const dial = scenarioOf(run).level?.dial;
      if (!dial || !editable(run) || !run.board.nodes.some((x) => x.kind === dial.on) || !dial.options.some((o) => o.id === action.option)) return run;
      return { ...run, dial: action.option, mods: { ...run.mods, dial: action.option } };
    }
    case "continue":
      return run.phase === "question" ? { ...run, phase: "cards" } : run;
    case "pick": {
      if (run.phase !== "cards" || !run.offer.includes(action.card) || !eligibleCards(run.board, run.picked).includes(action.card)) return run;
      const { level } = scenarioOf(run);
      const grant = grantOf(action.card, level);
      let { board } = run;
      const waveIndex = run.waveIndex + 1;
      const gift = grant.budget ?? 0;
      if (grant.part) {
        const at = freeCell(board, SPECS[grant.part].home)!;
        board = { ...board, nodes: [...board.nodes, { id: nextId(board, grant.part), kind: grant.part, at, boughtWave: waveIndex, paid: 0 }] };
      }
      const card = cardOf(action.card, level);
      return { ...run, board, budget: run.budget + gift, earned: run.earned + gift, mods: applyMods(run.mods, action.card, level), waveIndex, phase: "build", offer: [], picked: [...run.picked, action.card], notice: { tone: "info", text: t("Kart: {title}. {benefit}", { title: t(card.title), benefit: t(card.benefit) }) } };
    }
  }
}
