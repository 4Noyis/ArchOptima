/**
 * Kaydedilen koşu: dil değişince ve sayfa yenilenince sessionStorage'dan geri gelir. Kayıt oyunun eski bir sürümünden kalmış ya da bozulmuş olabilir;
 * bu yüzden ekrana ulaşmadan önce her alanı burada, tek yerde denetlenir. Güvenli bir başlangıç değeri olan eksik doldurulur, ötekiler koşuyu geçersiz kılar.
 */
import type { T } from "@/i18n/core";
import { analyze, CLIENT_ID, inBounds, linkKey, type Board, type Cell, type GNode, type Link } from "./board";
import { applyMods, cardOffer, eligibleCards, isCardId, type CardId } from "./cards";
import { SPECS, type ComponentKind } from "./components";
import { newRun, type Phase, type Run } from "./run";
import { isScenario, scenarioById, type Scenario } from "./scenario";
import { forecast, simulate, type Mods } from "./simulation";
import { checkpointAfter } from "./story";

/** Kaydın biçimi değişince artar. Numarasız kayıt, numara eklenmeden önceki sürümlerdendir (0). */
export const SAVE_VERSION = 1;
/** Bundan eski kayıtlar açılmaz. Eski bir koşu artık doldurulamayacaksa bu sayı yükseltilir. */
export const OLDEST_SAVE = 0;

/** Açık anlatım: karşılama turu, etkin senaryonun hikâyesi ya da kazanınca sorulan kapanış sorusu. */
export type Scene = "welcome" | "story" | "debrief" | null;
export type Opened = { run: Run; scene: Scene; /** Öğreticide "Anladım" denmiş adımlar. */ acked: string[] };
export type Save = Opened & { v: number };
export const toSave = (now: Opened): Save => ({ v: SAVE_VERSION, ...now });

type Raw = Record<string, unknown>;
const isObject = (x: unknown): x is Raw => typeof x === "object" && x !== null && !Array.isArray(x);
const isNumber = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
const isCount = (x: unknown): x is number => Number.isSafeInteger(x) && (x as number) >= 0;
const isMoney = (x: unknown): x is number => isNumber(x) && x >= 0;

/** Kaydedilmiş tahtayı denetler; bozuksa ya da bölümün başka bir haline aitse null. */
export function boardFrom(raw: unknown, sc: Scenario): Board | null {
  // Bölüm kimliği tutmuyorsa koşu, bölümün eski haliyle başlamıştır.
  if (!isObject(raw) || raw.level !== sc.level?.id || !Array.isArray(raw.nodes) || !Array.isArray(raw.links)) return null;
  const nodes: GNode[] = [];
  const taken = new Set<string>();
  for (const n of raw.nodes as unknown[]) {
    if (!isObject(n) || typeof n.id !== "string" || typeof n.kind !== "string" || !Object.hasOwn(SPECS, n.kind) || !isCount(n.boughtWave) || !isMoney(n.paid)) return null;
    if ((n.id === CLIENT_ID) !== (n.kind === "client") || !Array.isArray(n.at) || n.at.length !== 2 || !inBounds(n.at as Cell)) return null;
    const cell = `@${n.at.join()}`;
    if (taken.has(n.id) || taken.has(cell)) return null;
    taken.add(n.id).add(cell);
    nodes.push({ id: n.id, kind: n.kind as ComponentKind, at: [n.at[0], n.at[1]], boughtWave: n.boughtWave, paid: n.paid });
  }
  if (!taken.has(CLIENT_ID)) return null;
  const links: Link[] = [];
  for (const l of raw.links as unknown[]) {
    if (!isObject(l) || typeof l.from !== "string" || typeof l.to !== "string" || !taken.has(l.from) || !taken.has(l.to)) return null;
    const link = { from: l.from, to: l.to };
    if (links.some((x) => linkKey(x) === linkKey(link))) return null;
    links.push(link);
  }
  return { nodes, links, ...(sc.level ? { level: sc.level.id } : {}) };
}

const isCard = (sc: Scenario) => (id: unknown): id is CardId => isCardId(id, sc.level);

/** Eksik ya da bozuk değiştirici, alınan kartlardan yeniden hesaplanan değeri (`base`) alır. */
function modsFrom(raw: unknown, base: Mods, sc: Scenario): Mods {
  if (!isObject(raw)) return base;
  const out: Mods = { ...base };
  for (const k of ["appBonus", "dbRead", "dbWrite", "cacheHit", "lbMsCut", "lbBonus"] as const) if (isNumber(raw[k])) out[k] = raw[k];
  if (typeof raw.warm === "boolean") out.warm = raw.warm;
  if (!sc.level) return out;
  if (isNumber(raw.edgeShare)) out.edgeShare = raw.edgeShare;
  if (isOption(sc, raw.dial)) out.dial = raw.dial;
  if (Array.isArray(raw.cards) && raw.cards.every(isCard(sc))) out.cards = [...raw.cards];
  return out;
}
const isOption = (sc: Scenario, x: unknown): x is string => !!sc.level?.dial?.options.some((o) => o.id === x);

const PLAYED: readonly Phase[] = ["question", "cards", "lost", "won"];

/** Koşuyu denetler ve sonuç metinlerini etkin dilde yeniden üretir. Kurtarılamayan koşuda null. */
export function openRun(raw: unknown, t: T): Run | null {
  try {
    if (!isObject(raw) || typeof raw.scenario !== "string" || !isScenario(raw.scenario) || !isCount(raw.seed)) return null;
    const sc = scenarioById(raw.scenario);
    const { seed } = raw;
    const fresh = newRun(seed, raw.view === "3d" ? "3d" : "2d", sc.id);
    if (raw.phase === "select") return fresh;
    let phase = raw.phase as Phase;
    const played = PLAYED.includes(phase);
    if (!played && phase !== "build") return null;
    const { waveIndex, budget, spent, earned, tested } = raw;
    if (!isCount(waveIndex) || waveIndex >= sc.waves.length || !isMoney(budget) || !isNumber(spent) || !isNumber(earned)) return null;
    const last = waveIndex === sc.waves.length - 1;
    if (phase === "won" ? !last : played && phase !== "lost" && last) return null;
    // Oynanan her dalganın tahtası kayıtta durur; sonuçlar ondan yeniden hesaplanır.
    if (!Array.isArray(tested) || tested.length !== waveIndex + (played ? 1 : 0)) return null;

    // Kart her dalgadan sonra alınır: ilk dalgada liste boştur, sonra eksikse uydurulamaz.
    const picked: unknown = raw.picked ?? (waveIndex === 0 ? [] : null);
    if (!Array.isArray(picked) || !picked.every(isCard(sc))) return null;
    const dial = isOption(sc, raw.dial) ? raw.dial : fresh.dial;
    const modsAt = (cards: readonly CardId[]) => cards.reduce((m, c) => applyMods(m, c, sc.level), sc.level ? { ...fresh.mods, dial } : fresh.mods);
    const mods = modsFrom(raw.mods, modsAt(picked), sc);
    const board = boardFrom(raw.board, sc);
    if (!board) return null;

    const opts = { latencyGoalMs: sc.latencyGoalMs };
    const waves: Run["tested"] = [];
    for (const [i, x] of (tested as unknown[]).entries()) {
      const at = isObject(x) ? boardFrom(x.board, sc) : null;
      if (!at) return null;
      waves.push({ board: at, mods: modsFrom((x as Raw).mods, modsAt(picked.slice(0, i)), sc) });
    }
    const history = waves.map((x, i) => simulate(x.board, sc.waves[i], seed, x.mods, opts, t));
    // Kurallar değişmişse eski koşu bugün başka biter: ortasından sürdürülemez.
    if (history.some((h, i) => h.survived === (phase === "lost" && i === waveIndex))) return null;
    // Ekranın ilk işi bunlar: hata verecek tahta ekrana hiç gitmesin.
    analyze(board, t);
    forecast(board, sc.waves[waveIndex], mods, sc.latencyGoalMs, t);

    const answers = (wave: number) => checkpointAfter(sc.id, wave)?.answers ?? [];
    const answered: Run["answered"] = {};
    if (isObject(raw.answered)) for (const [wave, choice] of Object.entries(raw.answered)) if (isCount(choice) && choice < answers(Number(wave)).length) answered[Number(wave)] = choice;
    if (phase === "question" && !answers(waveIndex).length) phase = "cards";

    let offer: CardId[] = [];
    if (phase === "question" || phase === "cards") {
      const allowed = eligibleCards(board, picked);
      const kept = Array.isArray(raw.offer) && raw.offer.length > 0 && new Set(raw.offer).size === raw.offer.length && raw.offer.every((c) => allowed.includes(c));
      offer = kept ? [...(raw.offer as CardId[])] : cardOffer(board, picked, waveIndex, seed);
    }
    const selection = board.nodes.some((n) => n.id === raw.selection) ? (raw.selection as string) : null;
    return { ...fresh, phase, waveIndex, budget, spent, earned, board, mods, history, tested: waves, answered, dial, offer, picked: [...picked], selection };
  } catch {
    return null;
  }
}

/** Kaydı açar. Tanınmayan sürümde ya da kurtarılamayan koşuda null: oyun bölüm listesinden başlar. */
export function openSave(raw: unknown, t: T): Opened | null {
  if (!isObject(raw)) return null;
  const v = raw.v ?? 0;
  if (!isCount(v) || v < OLDEST_SAVE || v > SAVE_VERSION) return null;
  const run = openRun(raw.run, t);
  if (!run) return null;
  const { level } = scenarioById(run.scenario);
  const shown = raw.scene === "welcome" || raw.scene === "story" || (raw.scene === "debrief" && run.phase === "won" && !!level?.debrief);
  return {
    run,
    scene: shown && run.phase !== "select" ? (raw.scene as Scene) : null,
    acked: Array.isArray(raw.acked) ? raw.acked.filter((x) => typeof x === "string") : [],
  };
}
