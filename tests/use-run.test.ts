/** Ekrandaki koşu (src/components/game/useRun.ts): her başlangıç yeni tohum alır, sayfa yenilenince koşu aynı tohumla sürer. */
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { newSeed } from "@/components/game/seed";
import { useRun } from "@/components/game/useRun";
import { I18nProvider } from "@/i18n/context";
import type { Action } from "@/lib/game/run";
import old from "./fixtures/saved-main.json";

const KEY = "archoptima.handoff.game";
/** React'in boş bir bileşeni çalıştırmasına yeten kadar tarayıcı. */
const storage = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), clear: () => m.clear() };
};
let session: ReturnType<typeof storage>;
let local: ReturnType<typeof storage>;
let win: EventTarget;
let root: Root | null = null;
let now: ReturnType<typeof useRun>;
const seen = (x: typeof now) => void (now = x);

function Probe() {
  seen(useRun());
  return null;
}
/** Oyunun sayfasını açar. */
function open() {
  win = new EventTarget();
  const doc = Object.assign(new EventTarget(), { nodeType: 9 });
  const box = Object.assign(new EventTarget(), { nodeType: 1, tagName: "DIV", namespaceURI: "http://www.w3.org/1999/xhtml", ownerDocument: doc, textContent: "" });
  vi.stubGlobal("window", Object.assign(win, { document: doc, localStorage: local, sessionStorage: session, HTMLIFrameElement: class {} }));
  root = createRoot(box as unknown as Element);
  act(() => root!.render(createElement(I18nProvider, { lang: "tr", catalog: {} } as unknown as Parameters<typeof I18nProvider>[0], createElement(Probe))));
}
const leave = () => void win.dispatchEvent(new Event("pagehide"));
const reload = () => {
  leave();
  act(() => root!.unmount());
  open();
};
const go = (...actions: Action[]) => actions.forEach((a) => act(() => now.dispatch(a as Parameters<typeof now.dispatch>[0])));

beforeEach(() => {
  session = storage();
  local = storage();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("sessionStorage", session);
  vi.stubGlobal("localStorage", local);
  local.setItem("archoptima-game-tour", "1");
});
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
/** Math.random sırayla bu değerleri verir. */
const random = (...values: number[]) => {
  const spy = vi.spyOn(Math, "random");
  values.forEach((v) => spy.mockReturnValueOnce(v));
};

describe("yeni tohum", () => {
  it("rastgele sayıdan gelir, 1 ile 999.999 arasındadır ve öncekiyle aynı olmaz", () => {
    random(0, 0.25, 0.5, 0.9999999);
    expect([newSeed(0), newSeed(0), newSeed(0), newSeed(0)]).toEqual([1, 250_000, 500_000, 999_999]);
    random(0.5, 0.9999999);
    expect([newSeed(500_000), newSeed(999_999)]).toEqual([500_001, 1]);
  });
  it("bölüm her başladığında ve yeniden oynanınca değişir", () => {
    open();
    expect([now.run.phase, now.run.seed]).toEqual(["select", 1]); // sunucunun çizdiğiyle aynı
    random(0.1, 0.2, 0.3, 0.4);
    const seeds = [() => now.start("blog"), () => now.restart(), () => now.start("blog"), () => now.start("weather-api")].map((f) => {
      act(f);
      expect(now.run.phase).toBe("build");
      return now.run.seed;
    });
    expect(seeds).toEqual([100_000, 200_000, 300_000, 400_000]);
    expect([now.run.scenario, now.scene]).toEqual(["weather-api", "story"]);
  });
  it("ilk girişte açılan öğreticinin de kendi tohumu vardır", () => {
    local.clear();
    random(0.7);
    open();
    expect([now.run.scenario, now.run.phase, now.run.seed, now.scene]).toEqual(["tutorial", "build", 700_000, "welcome"]);
  });
});

describe("sayfa yenilenince", () => {
  const play = () => go({ type: "place", kind: "python" }, { type: "place", kind: "sqlite" }, { type: "connect", from: "client", to: "python-1" }, { type: "connect", from: "python-1", to: "sqlite-1" }, { type: "test" });
  // Üç tohum, üç ayrı yük sapması demek: sonuç başka bir tohumla hesaplanırsa en az ikisi tutmaz.
  it("koşu tohumu, kartları ve sonuçlarıyla kaldığı yerden sürer", () => {
    const loads = [0.1, 0.100001, 0.100002].map((at) => {
      open();
      random(at);
      act(() => now.start("blog"));
      play();
      act(() => now.setScene(null));
      const before = now;
      expect([before.run.phase, before.run.offer.length]).toEqual(["cards", 3]);
      reload();
      expect({ ...now.run, notice: null }).toEqual({ ...before.run, notice: null });
      expect(now.scene).toBeNull();
      const load = now.run.history[0].loads.client.load;
      act(() => root!.unmount());
      session.clear();
      return load;
    });
    expect(new Set(loads).size).toBe(3);
  });
  it("sayfadan ayrılmadan kayıt yazılmaz; ekran kapanınca dinleyici de kalkar", () => {
    open();
    act(() => now.start("blog"));
    expect(session.getItem(KEY)).toBeNull();
    leave();
    expect(JSON.parse(session.getItem(KEY)!)).toMatchObject({ v: 1, run: { scenario: "blog", seed: now.run.seed } });
    session.clear();
    const off = vi.spyOn(win, "removeEventListener");
    act(() => root!.unmount());
    expect(off.mock.calls.map(([name]) => name)).toContain("pagehide");
    leave();
    expect(session.getItem(KEY)).toBeNull();
  });
  it("eski sürümün koşusu sürer, bozuk kayıt bölüm listesini açar", () => {
    session.setItem(KEY, JSON.stringify(old.cards));
    open();
    expect([now.run.phase, now.run.scenario, now.run.answered]).toEqual(["cards", "blog", {}]);
    for (const raw of ["{", "null", JSON.stringify({ ...old.cards, scene: "story", run: { ...old.cards.run, waveIndex: 40 } })]) {
      act(() => root!.unmount());
      session.setItem(KEY, raw);
      open();
      expect([now.run.phase, now.scene], raw).toEqual(["select", null]);
    }
  });
});
