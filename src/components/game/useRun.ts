import { useCallback, useEffect, useReducer, useRef, useState, type Dispatch } from "react";
import { useI18n } from "@/i18n/context";
import { saveHandoffs, useHandoff } from "@/i18n/handoff";
import { newRun, reduceRun, type Action, type Run } from "@/lib/game/run";
import { openSave, toSave, type Scene } from "@/lib/game/saved";
import { TUTORIAL } from "@/lib/game/scenario";
import { tourSeen } from "./progress";
import { newSeed } from "./seed";

/**
 * Ekrandaki koşu: başlatma, yeniden oynama, kaydetme ve geri yükleme.
 * Her başlangıç yeni bir tohum alır: `dispatch` ile koşu başlatılamaz, `start` ya da `restart` çağrılır.
 */
export function useRun() {
  const { t } = useI18n();
  const reducer = useCallback((r: Run, a: Action) => reduceRun(r, a, t), [t]);
  // Sunucu ile tarayıcı aynı ekranı çizsin diye ilk tohum sabittir; oyun başlarken değişir.
  const [run, send] = useReducer(reducer, undefined, () => newRun(1));
  const [scene, setScene] = useState<Scene>(null);
  const [acked, setAcked] = useState<string[]>([]);
  const resumed = useRef(false);

  useHandoff<unknown>("game", toSave({ run, scene, acked }), (raw) => {
    const saved = openSave(raw, t);
    if (!saved) return;
    send({ type: "restore", run: saved.run });
    setScene(saved.scene);
    setAcked(saved.acked);
    resumed.current = saved.run.phase !== "select";
  });
  // Sayfa yenilenince de koşu, tohumuyla birlikte kaldığı yerden sürer.
  useEffect(() => {
    window.addEventListener("pagehide", saveHandoffs);
    return () => window.removeEventListener("pagehide", saveHandoffs);
  }, []);
  // İlk giriş: öğretici tahtası arkada açılır, anlatıcı neyin nerede olduğunu gösterir.
  useEffect(() => {
    if (resumed.current || tourSeen()) return;
    send({ type: "start", scenario: TUTORIAL.id, seed: newSeed(0) });
    setScene("welcome");
  }, []);

  const start = (scenario: string) => {
    send({ type: "menu" });
    send({ type: "start", scenario, seed: newSeed(run.seed) });
    setAcked([]);
    setScene("story");
  };
  const restart = () => {
    send({ type: "restart", seed: newSeed(run.seed) });
    setAcked([]);
  };
  const dispatch: Dispatch<Exclude<Action, { type: "start" | "restart" | "restore" }>> = send;
  return { run, dispatch, start, restart, scene, setScene, acked, setAcked };
}
