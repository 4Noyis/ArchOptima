"use client";

import { ReactFlowProvider } from "@xyflow/react";
import dynamic from "next/dynamic";
import { useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { ToolLogo } from "@/components/ToolLogo";
import type { ViewApi } from "./viewApi";
import type { SdDesign, SdEdgeKind, SdKind, SdNode, SdTool } from "@/lib/schema";
import { sdEdgeKinds } from "@/lib/schema";
import {
  KIND_ORDER,
  canConnect,
  edgeKey,
  edgeMeta,
  edgeSel,
  focusIds,
  freeCell,
  kindMeta,
  lintDesign,
  newNodeId,
  nodeSel,
  resolveSelection,
  toMermaid,
  toolsForKind,
  type SdDraft,
} from "@/lib/sd/model";
import { sdLogo } from "@/lib/sd/logos";
import { mAll } from "@/i18n/core";
import { useT } from "@/i18n/context";
import { LocaleLink } from "@/i18n/LocaleLink";
import { KindMark } from "./KindMark";
import { LevelIcon } from "./LevelIcon";
import { SdFlow2D } from "./SdFlow2D";

const SdScene3D = dynamic(() => import("./SdScene3D"), {
  ssr: false,
  loading: () => <SceneLoading />,
});

function SceneLoading() {
  const t = useT();
  return <div className="grid h-full place-items-center text-on-mat-muted">{t("3D sahne yükleniyor…")}</div>;
}

export type ResourceLite = { id: string; title: string; url: string; publisher?: string; year?: number; license?: string };

/* ------------------------------------------------------------------ */
/* Yerel taslak (tarayıcıda saklanır)                                   */
/* ------------------------------------------------------------------ */

const EVT = "archoptima-sd-draft";
const subscribe = (cb: () => void) => {
  window.addEventListener("storage", cb);
  window.addEventListener(EVT, cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener(EVT, cb);
  };
};
function useDraft(key: string, initial: SdDraft) {
  const raw = useSyncExternalStore(
    subscribe,
    () => localStorage.getItem(key),
    () => null,
  );
  const draft = useMemo<SdDraft>(() => {
    if (!raw) return initial;
    try {
      const d = JSON.parse(raw) as SdDraft;
      return Array.isArray(d.nodes) && Array.isArray(d.edges) ? d : initial;
    } catch {
      return initial;
    }
  }, [raw, initial]);
  const save = (d: SdDraft) => {
    localStorage.setItem(key, JSON.stringify(d));
    window.dispatchEvent(new Event(EVT));
  };
  const reset = () => {
    localStorage.removeItem(key);
    window.dispatchEvent(new Event(EVT));
  };
  return { draft, save, reset, changed: raw !== null };
}

const reducedQuery = "(prefers-reduced-motion: reduce)";
const useReduced = () =>
  useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(reducedQuery);
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    () => window.matchMedia(reducedQuery).matches,
    () => false,
  );

/* ------------------------------------------------------------------ */

type Tab = "selection" | "check" | "about" | "industry";
/** Şablon yerine arenadan gelen başlangıç tasarımı. `draft` her çizimde aynı nesne olmalıdır (useMemo). */
export type ArenaStart = { id: string; draft: SdDraft; about: ReactNode };

export function SdWorkspace({
  template,
  arena,
  tools,
  resources,
  storageKey,
  startEditing = false,
}: {
  template: SdDesign | null;
  arena?: ArenaStart;
  tools: Record<string, SdTool>;
  resources: Record<string, ResourceLite>;
  storageKey: string;
  startEditing?: boolean;
}) {
  const t = useT();
  const start = arena?.draft;
  const initial = useMemo<SdDraft>(() => start ?? (template ? { title: template.title, nodes: template.nodes, edges: template.edges } : { title: t("Yeni sistem tasarımı"), nodes: [], edges: [] }), [start, template, t]);
  const { draft, save, reset, changed } = useDraft(storageKey, initial);
  const reduced = useReduced();
  // Düzenleme 2D haritada yapılır; boş tuval doğrudan 2D açılır.
  const [view, setView] = useState<"2d" | "3d" | null>(startEditing ? "2d" : null);
  const effView = view ?? (reduced ? "2d" : "3d");
  const [motion, setMotion] = useState<boolean | null>(null);
  const animated = motion ?? !reduced;
  const [editing, setEditing] = useState(startEditing);
  const [selected, setSelected] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>(template || arena ? "about" : "selection");
  const [newKind, setNewKind] = useState<SdEdgeKind>("sync");
  const [status, setStatus] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const api = useRef<ViewApi | null>(null);

  const focus = useMemo(() => focusIds(draft, selected), [draft, selected]);
  const lints = useMemo(() => lintDesign(draft, tools, t), [draft, tools, t]);
  const flagged = useMemo(() => {
    const worst = new Map<string, "error" | "warn">();
    for (const level of ["warn", "error"] as const) for (const l of lints) if (l.level === level) for (const id of l.nodes) worst.set(id, level);
    return worst;
  }, [lints]);
  const sel = resolveSelection(draft, selected);

  const select = (id: string | null) => {
    setSelected(id);
    if (id) setTab("selection");
  };
  const update = (d: Partial<SdDraft>) => save({ ...draft, ...d });
  const updateNode = (id: string, patch: Partial<SdNode>) => update({ nodes: draft.nodes.map((n) => (n.id === id ? { ...n, ...patch } : n)) });

  const addNode = (kind: SdKind) => {
    const near = sel?.type === "node" ? ([sel.node.at[0] + 1, sel.node.at[1]] as [number, number]) : ([0, 0] as [number, number]);
    const id = newNodeId(draft.nodes, kind);
    const node: SdNode = { id, kind, label: t(kindMeta[kind].label), tools: [], at: freeCell(draft.nodes, near) };
    update({ nodes: [...draft.nodes, node] });
    setSelected(nodeSel(id));
    setTab("selection");
    setStatus({ tone: "ok", text: t("{kind} eklendi. Haritada sürükleyip taşıyabilir, kenarındaki noktadan başka bileşene sürükleyerek bağlayabilirsiniz.", { kind: t(kindMeta[kind].label) }) });
  };
  const connect = (from: string, to: string, kind: SdEdgeKind = newKind) => {
    const c = canConnect(draft, from, to, t);
    if (!c.ok) {
      setStatus({ tone: "error", text: t("Bağlanamaz: {reason}", { reason: c.reason }) });
      return false;
    }
    const e = { from, to, kind };
    update({ edges: [...draft.edges, e] });
    setSelected(edgeSel(e));
    setStatus({ tone: "ok", text: t("Bağlantı eklendi ({kind}).", { kind: t(edgeMeta[kind].label) }) });
    return true;
  };
  const move = (id: string, at: [number, number]) => {
    const other = draft.nodes.find((n) => n.id !== id && n.at[0] === at[0] && n.at[1] === at[1]);
    const dest = other ? freeCell(draft.nodes.filter((n) => n.id !== id), at) : at;
    updateNode(id, { at: dest });
  };
  const removeNode = (id: string) => {
    update({ nodes: draft.nodes.filter((n) => n.id !== id), edges: draft.edges.filter((e) => e.from !== id && e.to !== id) });
    setSelected(null);
  };

  const mermaid = useMemo(() => toMermaid(draft, tools, t), [draft, tools, t]);
  const copyMermaid = async () => {
    await navigator.clipboard.writeText(mermaid);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  const downloadJson = () => {
    const blob = new Blob([JSON.stringify(draft, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${(template?.id ?? arena?.id ?? t("sistem-tasarimi")).replace(/[^a-z0-9-]/gi, "-")}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const counts = { error: lints.filter((l) => l.level === "error").length, warn: lints.filter((l) => l.level === "warn").length };

  return (
    <div
      className="grid gap-x-5 gap-y-6 lg:grid-cols-[minmax(0,1fr)_370px]"
      onKeyDown={(e) => {
        const el = e.target as HTMLElement;
        if (e.key === "Escape" && selected && !["INPUT", "SELECT", "TEXTAREA"].includes(el.tagName)) select(null);
      }}
    >
      {/* ---------------- Tuval ---------------- */}
      <section aria-label={t("Tasarım tuvali")} className="min-w-0">
        <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-3">
          <Toggle label={t("Görünüm")} value={effView} options={[["2d", t("2D harita")], ["3d", t("3D fabrika")]]} onChange={(v) => setView(v as "2d" | "3d")} />
          <Toggle label={t("Hareket")} value={animated ? "on" : "off"} options={[["on", t("Canlı")], ["off", t("Durgun")]]} onChange={(v) => setMotion(v === "on")} />
          <button
            type="button"
            onClick={() => {
              setEditing((e) => !e);
              if (!editing && effView === "3d") setView("2d");
            }}
            aria-pressed={editing}
            className={`flex h-9 items-center gap-2 px-4 text-base ${editing ? "foam-button" : "cutter-button"}`}
          >
            <svg aria-hidden viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.8">
              <path d={editing ? "M2.5 8.5l3.5 3.5 7.5-8" : "M3 13l.7-3L11 2.7 13.3 5 6 12.3zM9.5 4.2l2.3 2.3"} />
            </svg>
            {editing ? t("Düzenleme açık") : t("Düzenle")}
          </button>
          <div className="ml-auto flex items-center gap-1.5" role="group" aria-label={t("Yakınlaştırma")}>
            <SmallBtn label={t("Yakınlaştır")} onClick={() => api.current?.zoomIn()} icon="M8 2.5v11M2.5 8h11" />
            <SmallBtn label={t("Uzaklaştır")} onClick={() => api.current?.zoomOut()} icon="M2.5 8h11" />
            <SmallBtn label={t("Tümünü sığdır")} onClick={() => api.current?.fit()} icon="M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10" />
          </div>
        </div>

        {/* Parça kutusu: mat üstünde, tahtaya konmayı bekleyen karton parçalar */}
        {editing && (
          <div className="mb-5">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <p className="font-condensed text-lg font-semibold">{t("Bileşen ekle")}</p>
              <label className="flex items-center gap-2 text-sm font-medium text-on-mat-muted">
                {t("Yeni bağlantı türü")}
                <select value={newKind} onChange={(e) => setNewKind(e.target.value as SdEdgeKind)} className="field px-1.5 py-1 text-sm font-medium">
                  {sdEdgeKinds.map((k) => (
                    <option key={k} value={k}>
                      {t(edgeMeta[k].label)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="flex flex-wrap gap-x-2 gap-y-3">
              {KIND_ORDER.map((k) => (
                <button key={k} type="button" onClick={() => addNode(k)} title={t(kindMeta[k].hint)} className="foam-button flex items-center gap-2 py-1 pr-2.5 pl-1 text-sm">
                  <KindMark kind={k} size={24} />
                  {t(kindMeta[k].label)}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="relative h-[440px] overflow-hidden sm:h-[min(72vh,680px)] sm:min-h-[440px] rounded-sheet border border-mat-line">
          {draft.nodes.length === 0 ? (
            <div className="mat-grid grid h-full place-items-center p-6 text-center text-on-mat-muted">
              <div className="max-w-[52ch] bg-mat px-5 py-4">
                <p className="font-condensed text-2xl font-semibold text-on-mat">{t("Tuval boş.")}</p>
                <p className="mt-1">{editing ? t("Yukarıdan bir bileşen ekleyerek başlayın (ör. İstemci → Yük dengeleyici → Uygulama servisi).") : t("“Düzenle”yi açıp bileşen ekleyin ya da galeriden bir şablonla başlayın.")}</p>
              </div>
            </div>
          ) : effView === "2d" ? (
            <ReactFlowProvider>
              <SdFlow2D design={draft} tools={tools} selected={selected} focus={focus} flagged={flagged} editable={editing} animated={animated} onSelect={select} onMove={move} onConnect={(a, b) => connect(a, b)} apiRef={api} />
            </ReactFlowProvider>
          ) : (
            <SdScene3D design={draft} tools={tools} selected={selected} focus={focus} animated={animated} onSelect={select} apiRef={api} />
          )}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 font-condensed text-sm font-medium text-on-mat-muted">
          {sdEdgeKinds.map((k) => (
            <span key={k} className="flex items-center gap-2" title={t(edgeMeta[k].hint)}>
              <ThreadSample kind={k} />
              {t(edgeMeta[k].label)}
            </span>
          ))}
          <span className="ml-auto flex flex-wrap gap-x-5">
            <button type="button" onClick={copyMermaid} className="link-on-mat">
              {copied ? t("Kopyalandı") : t("Mermaid olarak kopyala")}
            </button>
            <button type="button" onClick={downloadJson} className="link-on-mat">
              {t("JSON indir")}
            </button>
            {changed && (
              <button
                type="button"
                onClick={() => {
                  if (window.confirm(arena ? t("Bu tarayıcıdaki değişiklikler silinip arenadaki hâline dönülsün mü?") : template ? t("Bu tarayıcıdaki değişiklikler silinip şablona dönülsün mü?") : t("Bu tarayıcıdaki tasarım silinsin mi?"))) {
                    reset();
                    setSelected(null);
                  }
                }}
                className="link-on-mat"
              >
                {arena ? t("Arenadaki hâline dön") : template ? t("Şablona dön") : t("Temizle")}
              </button>
            )}
          </span>
        </div>
        {/* Hata rengi mat üstünde okunmaz (kural 1): hata karton şeritte, işaretiyle yazar. */}
        <p role="status" aria-live="polite" className="mt-2 min-h-[1.5rem] text-sm">
          {status?.tone === "error" ? (
            <span className="foam flex w-fit items-start gap-2 rounded-cut px-3 py-1.5 font-medium text-bad">
              <LevelIcon level="error" /> {status.text}
            </span>
          ) : (
            <span className="text-on-mat-muted">{status?.text ?? (changed ? t("Değişiklikleriniz yalnız bu tarayıcıda saklanıyor.") : "")}</span>
          )}
        </p>
      </section>

      {/* ---------------- Yan panel ---------------- */}
      <aside className="foam min-w-0 self-start rounded-sheet lg:sticky lg:top-[4.75rem] lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto">
        <div role="tablist" aria-label="Panel" className="sticky top-0 z-10 flex border-b border-foam-edge bg-foam px-3 max-lg:static">
          {(
            [
              ["selection", t("Seçim")],
              ["check", counts.error + counts.warn ? t("Denetim ({n})", { n: counts.error + counts.warn }) : t("Denetim")],
              ["about", arena ? t("Bölüm") : t("Şablon")],
              ["industry", t("Sektörde")],
            ] as [Tab, string][]
          ).map(([id, l]) => (
            <button
              key={id}
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={`-mb-px border-b-3 px-2.5 pt-2.5 pb-2 text-base font-medium focus-visible:-outline-offset-2 ${tab === id ? "border-petrol text-ink" : "border-transparent text-ink-muted hover:border-foam-edge hover:text-ink"}`}
            >
              {l}
            </button>
          ))}
        </div>
        <div className="p-5 text-sm" role="tabpanel">
          {tab === "selection" && (
            <SelectionPanel
              draft={draft}
              sel={sel}
              tools={tools}
              editing={editing}
              onSelect={select}
              updateNode={updateNode}
              removeNode={removeNode}
              updateEdges={(edges) => update({ edges })}
              connect={connect}
              lints={lints}
            />
          )}
          {tab === "check" && <CheckPanel lints={lints} draft={draft} onSelect={select} />}
          {tab === "about" && <AboutPanel template={template} arena={arena?.about} draft={draft} editing={editing} onTitle={(title) => update({ title })} resources={resources} />}
          {tab === "industry" && <IndustryPanel template={template} draft={draft} tools={tools} resources={resources} />}
        </div>
      </aside>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Seçim paneli                                                         */
/* ------------------------------------------------------------------ */

function SelectionPanel({
  draft,
  sel,
  tools,
  editing,
  onSelect,
  updateNode,
  removeNode,
  updateEdges,
  connect,
  lints,
}: {
  draft: SdDraft;
  sel: ReturnType<typeof resolveSelection>;
  tools: Record<string, SdTool>;
  editing: boolean;
  onSelect: (id: string | null) => void;
  updateNode: (id: string, patch: Partial<SdNode>) => void;
  removeNode: (id: string) => void;
  updateEdges: (edges: SdDraft["edges"]) => void;
  connect: (from: string, to: string, kind?: SdEdgeKind) => boolean;
  lints: ReturnType<typeof lintDesign>;
}) {
  const t = useT();
  const [target, setTarget] = useState("");
  const byId = new Map(draft.nodes.map((n) => [n.id, n]));

  if (!sel)
    return (
      <div className="space-y-3">
        <p className="text-ink-muted">{t("Haritada ya da 3D sahnede bir bileşene veya bağlantıya tıklayın. Klavyeyle: Tab ile gezip Enter ile seçin ya da aşağıdaki listeyi kullanın.")}</p>
        <ul className="divide-y divide-foam-edge border-y border-foam-edge empty:hidden" aria-label={t("Bileşenler")}>
          {draft.nodes.map((n) => (
            <li key={n.id}>
              <button type="button" onClick={() => onSelect(nodeSel(n.id))} className="flex w-full items-center gap-2.5 py-1.5 text-left text-base font-medium hover:bg-foam-2 focus-visible:-outline-offset-2">
                <KindMark kind={n.kind} size={22} />
                <span className="truncate">{n.label}</span>
                <span className="ml-auto shrink-0 text-sm text-ink-muted">{t(kindMeta[n.kind].short)}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    );

  if (sel.type === "edge") {
    const e = sel.edge;
    const a = byId.get(e.from);
    const b = byId.get(e.to);
    const k = edgeKey(e);
    const setEdge = (patch: Partial<typeof e>) => {
      const next = { ...e, ...patch };
      updateEdges(draft.edges.map((x) => (edgeKey(x) === k ? next : x)));
      onSelect(edgeSel(next));
    };
    return (
      <div className="space-y-3">
        <p className="font-condensed font-medium text-ink-muted">{t("Bağlantı")}</p>
        <p className="font-condensed text-xl leading-tight font-semibold">
          <button className="link font-semibold" onClick={() => onSelect(nodeSel(e.from))}>
            {a?.label}
          </button>{" "}
          →{" "}
          <button className="link font-semibold" onClick={() => onSelect(nodeSel(e.to))}>
            {b?.label}
          </button>
        </p>
        <div className="flex items-start gap-3">
          <span className="mt-1 shrink-0">
            <ThreadSample kind={e.kind} />
          </span>
          <p>
            <b>{t(edgeMeta[e.kind].label)}:</b> {t(edgeMeta[e.kind].hint)}
            {e.label && <> {t("Etiket: “{label}”.", { label: e.label })}</>}
          </p>
        </div>
        {editing && (
          <fieldset className="space-y-3">
            <legend className="mb-1.5 text-base font-semibold">{t("Türü (birini seçin)")}</legend>
            <div className="flex flex-wrap gap-1.5">
              {sdEdgeKinds.map((kind) => (
                <label key={kind} className={`cursor-pointer rounded-cut border px-2.5 py-1 font-medium has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-petrol ${e.kind === kind ? "border-petrol bg-petrol text-foam" : "border-ink-muted hover:bg-foam-2"}`}>
                  <input type="radio" name="edge-kind" className="sr-only" checked={e.kind === kind} onChange={() => setEdge({ kind })} />
                  {t(edgeMeta[kind].label)}
                </label>
              ))}
            </div>
            <label className="block text-sm font-medium">
              {t("Etiket")}
              <input value={e.label ?? ""} onChange={(ev) => setEdge({ label: ev.target.value || undefined })} className="field mt-1 w-full px-2.5 py-1.5 font-sans text-base" />
            </label>
            <div className="flex gap-2">
              <button
                type="button"
                className={QUIET}
                onClick={() => {
                  const rest = { ...draft, edges: draft.edges.filter((x) => edgeKey(x) !== k) };
                  const c = canConnect(rest, e.to, e.from, t);
                  if (!c.ok) return window.alert(t("Yön çevrilemez: {reason}", { reason: c.reason }));
                  const next = { ...e, from: e.to, to: e.from };
                  updateEdges([...rest.edges, next]);
                  onSelect(edgeSel(next));
                }}
              >
                {t("Yönü çevir")}
              </button>
              <button
                type="button"
                className={`${QUIET} text-bad`}
                onClick={() => {
                  updateEdges(draft.edges.filter((x) => edgeKey(x) !== k));
                  onSelect(null);
                }}
              >
                {t("Bağlantıyı sil")}
              </button>
            </div>
          </fieldset>
        )}
        <LintList lints={lints.filter((l) => l.nodes.includes(e.from) && l.nodes.includes(e.to))} />
        <button type="button" onClick={() => onSelect(null)} className="link block text-sm font-medium">
          {t("Seçimi kaldır (Esc)")}
        </button>
      </div>
    );
  }

  const n = sel.node;
  const m = kindMeta[n.kind];
  const allowed = toolsForKind(n.kind, tools);
  const ins = draft.edges.filter((e) => e.to === n.id);
  const outs = draft.edges.filter((e) => e.from === n.id);
  const nodeLints = lints.filter((l) => l.nodes.includes(n.id));

  return (
    <div className="space-y-4">
      <p className="flex items-center gap-2.5 font-condensed text-base font-medium text-ink-muted">
        <KindMark kind={n.kind} size={26} />
        {t(m.label)}
        {(n.replicas ?? 1) > 1 && <span className="rounded-cut bg-foam-2 px-1.5 font-semibold text-ink">×{n.replicas}</span>}
      </p>
      {editing ? (
        <label className="block text-sm font-medium">
          {t("Ad")}
          <input value={n.label} onChange={(e) => updateNode(n.id, { label: e.target.value })} className="field mt-1 w-full px-2.5 py-1.5 font-sans text-base" />
        </label>
      ) : (
        <h2 className="text-2xl leading-tight">{n.label}</h2>
      )}
      <p className="text-ink-muted">{t(m.hint)}</p>
      {n.note && <p className="rounded-cut bg-foam-2 px-3 py-2">{n.note}</p>}

      {editing && (
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-sm font-medium">
            {t("Tür")}
            <select
              value={n.kind}
              onChange={(e) => {
                const kind = e.target.value as SdKind;
                const keep = n.tools.filter((id) => tools[id]?.kinds.includes(kind));
                updateNode(n.id, { kind, tools: keep });
              }}
              className="field mt-1 w-full px-2 py-1.5 text-base"
            >
              {KIND_ORDER.map((k) => (
                <option key={k} value={k}>
                  {t(kindMeta[k].label)}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-medium">
            {t("Örnek sayısı")}
            <input type="number" min={1} max={9} value={n.replicas ?? 1} onChange={(e) => updateNode(n.id, { replicas: Math.min(9, Math.max(1, Number(e.target.value) || 1)) })} className="field mt-1 w-full px-2.5 py-1.5 font-sans text-base" />
          </label>
        </div>
      )}

      <div>
        <h3 className={HEAD}>{editing ? t("Araçlar (birden fazla seçebilirsiniz)") : t("Yaygın gerçekleştirmeler")}</h3>
        {editing ? (
          <>
            <ul className="space-y-1.5">
              {allowed.map((tool) => {
                const on = n.tools.includes(tool.id);
                return (
                  <li key={tool.id}>
                    <label className={`flex cursor-pointer items-start gap-2.5 rounded-cut border px-2.5 py-1.5 ${on ? "border-petrol bg-foam-2" : "border-foam-edge hover:bg-foam-2"}`} title={tool.benefits.join("; ")}>
                      <input type="checkbox" checked={on} onChange={() => updateNode(n.id, { tools: on ? n.tools.filter((x) => x !== tool.id) : [...n.tools, tool.id] })} className="mt-1 size-4 accent-petrol" />
                      <ToolLogo logo={sdLogo(tool.id, t)} size={18} className="mt-0.5" />
                      <span className="min-w-0">
                        <span className="block text-base leading-5 font-semibold">{tool.name}</span>
                        <span className="block font-sans text-xs text-ink-muted">{tool.summary}</span>
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
            <p className="mt-2 text-xs text-ink-muted">{t("Yalnız bu türe uygun araçlar listelenir; ör. RabbitMQ bir veritabanı, PostgreSQL bir kuyruk olarak seçilemez.")}</p>
          </>
        ) : n.tools.length ? (
          <ul className="divide-y divide-foam-edge border-y border-foam-edge">
            {n.tools.map((id) => {
              const tool = tools[id];
              return (
                <li key={id} className="py-2">
                  <p className="flex items-center gap-2 font-condensed text-base font-semibold">
                    <ToolLogo logo={sdLogo(id, t)} size={18} />
                    {tool?.name ?? id}
                    {tool?.openSource && <span className="text-sm font-medium text-ink-muted">{t("açık kaynak")}</span>}
                  </p>
                  {tool && (
                    <ul className="list-disc pl-[2.6rem] text-xs text-ink-muted marker:text-foam-edge">
                      {tool.benefits.map((x) => (
                        <li key={x}>{x}</li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-ink-muted">{t("Araç seçilmedi.")}</p>
        )}
        {!editing && n.tools.length > 1 && <p className="mt-2 text-xs text-ink-muted">{t("Bunlar seçeneklerdir; birlikte kullanılmaları gerekmez.")}</p>}
      </div>

      <div>
        <h3 className={HEAD}>{t("Bağlantılar")}</h3>
        {ins.length + outs.length === 0 && <p className="text-ink-muted">{t("Bağlantı yok.")}</p>}
        <ul>
          {ins.map((e) => (
            <li key={edgeKey(e)}>
              <button type="button" onClick={() => onSelect(edgeSel(e))} className="flex w-full items-baseline gap-2 rounded-cut py-1 text-left text-base hover:bg-foam-2">
                <span className="text-ink-muted">←</span>
                <span className="font-semibold">{byId.get(e.from)?.label}</span>
                <span className="text-sm text-ink-muted">{t(edgeMeta[e.kind].label)}{e.label ? `: ${e.label}` : ""}</span>
              </button>
            </li>
          ))}
          {outs.map((e) => (
            <li key={edgeKey(e)}>
              <button type="button" onClick={() => onSelect(edgeSel(e))} className="flex w-full items-baseline gap-2 rounded-cut py-1 text-left text-base hover:bg-foam-2">
                <span className="text-ink-muted">→</span>
                <span className="font-semibold">{byId.get(e.to)?.label}</span>
                <span className="text-sm text-ink-muted">{t(edgeMeta[e.kind].label)}{e.label ? `: ${e.label}` : ""}</span>
              </button>
            </li>
          ))}
        </ul>
        {editing && (
          <div className="mt-3 flex items-stretch gap-2">
            <label className="sr-only" htmlFor="sd-connect">
              {t("Bağlanacak bileşen")}
            </label>
            <select id="sd-connect" value={target} onChange={(e) => setTarget(e.target.value)} className="field min-w-0 flex-1 px-2 py-1.5 text-base">
              <option value="">{t("Bağlanacak bileşen…")}</option>
              {draft.nodes
                .filter((x) => x.id !== n.id)
                .map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.label}
                  </option>
                ))}
            </select>
            <button type="button" disabled={!target} onClick={() => connect(n.id, target) && setTarget("")} className="cutter-button px-4 text-base disabled:bg-foam-2 disabled:text-ink-muted disabled:shadow-none">
              {t("Bağla")}
            </button>
          </div>
        )}
      </div>

      <LintList lints={nodeLints} />

      {editing && (
        <button type="button" onClick={() => removeNode(n.id)} className={`${QUIET} text-bad`}>
          {t("Bileşeni sil")}
        </button>
      )}
      <button type="button" onClick={() => onSelect(null)} className="link block text-sm font-medium">
        {t("Seçimi kaldır (Esc)")}
      </button>
    </div>
  );
}

const lintStyle = mAll({
  error: { box: "bg-bad-tint", name: "text-bad", label: "Yapılmamalı" },
  warn: { box: "bg-warn-tint", name: "text-warn", label: "Dikkat" },
  info: { box: "bg-foam-2", name: "text-petrol", label: "Not" },
});

function LintList({ lints, children }: { lints: ReturnType<typeof lintDesign>; children?: (l: ReturnType<typeof lintDesign>[number]) => React.ReactNode }) {
  const t = useT();
  if (!lints.length) return null;
  return (
    <ul className="space-y-2">
      {lints.map((l, i) => (
        <li key={i} className={`flex gap-2.5 rounded-cut px-3 py-2.5 ${lintStyle[l.level].box}`}>
          <LevelIcon level={l.level} />
          <div className="min-w-0">
            <b className={`font-condensed text-base leading-tight font-semibold ${lintStyle[l.level].name}`}>{t(lintStyle[l.level].label)}</b>
            <p>{l.message}</p>
            {children?.(l)}
          </div>
        </li>
      ))}
    </ul>
  );
}

function CheckPanel({ lints, draft, onSelect }: { lints: ReturnType<typeof lintDesign>; draft: SdDraft; onSelect: (id: string | null) => void }) {
  const t = useT();
  return (
    <div className="space-y-4">
      <p className="text-ink-muted">
        {t("Yaygın tasarım hataları için kural tabanlı denetim. Bu bir doğrulama değildir: kapasite, maliyet ve gerçek yük ölçülmez. Kurallar taslaktır.")}
      </p>
      {!lints.length && (
        <p className="flex gap-2.5 rounded-cut bg-ok-tint px-3 py-2.5 font-medium text-ok">
          <LevelIcon level="ok" />
          {t("Bu kurallarla bir sorun bulunmadı.")}
        </p>
      )}
      <LintList lints={lints}>
        {(l) =>
          l.nodes.length > 0 && (
            <span className="mt-1 flex flex-wrap gap-x-4">
              {l.nodes.map((id) => (
                <button key={id} type="button" onClick={() => onSelect(nodeSel(id))} className="link font-medium">
                  {draft.nodes.find((n) => n.id === id)?.label ?? id}
                </button>
              ))}
            </span>
          )
        }
      </LintList>
    </div>
  );
}

function RefLink({ r, res }: { r: { resource: string; section?: string; why: string }; res?: ResourceLite }) {
  const t = useT();
  return (
    <li>
      {res ? (
        <a href={res.url} target="_blank" rel="noreferrer" className="link font-medium">
          {res.title}
        </a>
      ) : (
        <b>{r.resource}</b>
      )}
      {r.section && <span className="text-ink-muted">, {t("bölüm: “{section}”", { section: r.section })}</span>}
      <span className="block text-ink-muted">{r.why}</span>
    </li>
  );
}

function AboutPanel({ template, arena, draft, editing, onTitle, resources }: { template: SdDesign | null; arena?: ReactNode; draft: SdDraft; editing: boolean; onTitle: (t: string) => void; resources: Record<string, ResourceLite> }) {
  const t = useT();
  return (
    <div className="space-y-5">
      {editing ? (
        <label className="block text-sm font-medium">
          {t("Tasarım adı")}
          <input value={draft.title} onChange={(e) => onTitle(e.target.value)} className="field mt-1 w-full px-2.5 py-1.5 font-sans text-base" />
        </label>
      ) : (
        <h2 className="text-2xl leading-tight">{draft.title}</h2>
      )}
      {arena}
      {!template && !arena && <p className="text-ink-muted">{t("Boş tasarım. Galerideki şablonlar gereksinimler, kararlar ve kaynaklarla gelir.")}</p>}
      {template && (
        <>
          <p>{template.summary}</p>
          <div>
            <h3 className={HEAD}>{t("İşlevsel gereksinimler")}</h3>
            <ul className="list-disc space-y-1 pl-4 marker:text-ink-muted">
              {template.requirements.functional.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className={HEAD}>{t("İşlevsel olmayan gereksinimler")}</h3>
            <ul className="list-disc space-y-1 pl-4 marker:text-ink-muted">
              {template.requirements.nonFunctional.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className={HEAD}>{t("Kilit kararlar ve ödünleşimler")}</h3>
            <dl className="space-y-2.5">
              {template.decisions.map((d) => (
                <div key={d.title}>
                  <dt className="font-medium">{d.title}</dt>
                  <dd className="text-ink-muted">{d.why}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div>
            <h3 className={HEAD}>{t("Kaynaklar")}</h3>
            <ul className="space-y-2.5">
              {template.refs.map((r) => (
                <RefLink key={r.resource + (r.section ?? "")} r={r} res={resources[r.resource]} />
              ))}
            </ul>
          </div>
          <p className="border-t border-foam-edge pt-3 text-xs text-ink-muted">
            {t("Taslak, uzman incelemesi bekliyor ({owner}, {date}). Çizim ArchOptima'nın kendi genel modelidir; kaynaklardaki diyagramların kopyası değildir.", { owner: template.review.owner ?? "", date: template.review.date ?? "" })}
          </p>
        </>
      )}
    </div>
  );
}

function IndustryPanel({ template, draft, tools, resources }: { template: SdDesign | null; draft: SdDraft; tools: Record<string, SdTool>; resources: Record<string, ResourceLite> }) {
  const t = useT();
  const used = [...new Set(draft.nodes.flatMap((n) => n.tools))].map((id) => tools[id]).filter(Boolean);
  return (
    <div className="space-y-6">
      <div>
        <h3 className={HEAD}>{t("Şirketler bunu nasıl kullanıyor?")}</h3>
        {template?.seenAt.length ? (
          <ul className="divide-y divide-foam-edge border-y border-foam-edge">
            {template.seenAt.map((s) => {
              const r = resources[s.resource];
              return (
                <li key={s.company + s.resource} className="py-2.5">
                  <p className="font-condensed text-base font-semibold">
                    {s.company} <span className="font-medium text-ink-muted">{s.year}</span>
                  </p>
                  <span className="block">{s.note}</span>
                  {r && (
                    <a href={r.url} target="_blank" rel="noreferrer" className="link mt-1 block w-fit">
                      {r.title}
                      {r.publisher ? `, ${r.publisher}` : ""}
                    </a>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-ink-muted">{t("Bu şablon için doğrulanmış bir şirket yazısı henüz eklenmedi. Yalnız kaynağını okuyup doğruladığımız örnekleri gösteriyoruz.")}</p>
        )}
        <p className="mt-2 text-xs text-ink-muted">{t("Notlar yazıların yayımlandığı yıla aittir; şirketlerin bugünkü mimarisi farklı olabilir.")}</p>
      </div>
      <div>
        <h3 className={HEAD}>{t("Bu tasarımdaki araçlar")}</h3>
        {used.length ? (
          <ul className="space-y-3">
            {used.map((tool) => (
              <li key={tool.id}>
                <p className="flex items-center gap-2 font-condensed text-base font-semibold">
                  <ToolLogo logo={sdLogo(tool.id, t)} size={18} />
                  {tool.name}
                  <span className="text-sm font-medium text-ink-muted">{tool.kinds.map((k) => t(kindMeta[k].short)).join(", ")}</span>
                </p>
                <p className="text-ink-muted">{tool.summary}</p>
                {tool.docs.map((d) => resources[d]).filter(Boolean).map((r) => (
                  <a key={r!.id} href={r!.url} target="_blank" rel="noreferrer" className="link block w-fit">
                    {r!.title}
                  </a>
                ))}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-ink-muted">{t("Henüz araç seçilmedi.")}</p>
        )}
      </div>
      <LocaleLink href="/resources" className="link block w-fit font-medium">
        {t("Tüm kaynaklar")}
      </LocaleLink>
    </div>
  );
}

/* ------------------------------------------------------------------ */

/** Panel içi başlık ve ikincil düğme: sarı olmayan, karton üstünde ince çerçeveli. */
export const HEAD = "mb-1.5 text-lg leading-tight";
const QUIET = "rounded-cut border border-ink-muted px-3 py-1 text-sm font-semibold hover:bg-foam-2";

/** Bağlantı türünün örneği: karton şerit ve üstündeki çizgi. */
function ThreadSample({ kind }: { kind: SdEdgeKind }) {
  const m = edgeMeta[kind];
  return (
    <svg width="44" height="13" aria-hidden className="shrink-0">
      <rect y="2.5" width="44" height="10.5" fill="var(--color-foam-edge)" />
      <rect width="44" height="10.5" fill="var(--color-foam)" />
      <line x1="3" y1="5.25" x2="41" y2="5.25" stroke={m.color} strokeWidth={m.width} strokeDasharray={m.dash} />
    </svg>
  );
}

function Toggle({ label, value, options, onChange }: { label: string; value: string; options: [string, string][]; onChange: (v: string) => void }) {
  return (
    <div className="foam flex h-9 rounded-cut p-[3px]" role="radiogroup" aria-label={label}>
      {options.map(([v, l]) => (
        <button key={v} type="button" role="radio" aria-checked={value === v} onClick={() => onChange(v)} className={`rounded-[2px] px-3 text-base font-medium ${value === v ? "bg-petrol text-foam" : "text-ink-muted hover:bg-foam-2 hover:text-ink"}`}>
          {l}
        </button>
      ))}
    </div>
  );
}

function SmallBtn({ label, onClick, icon }: { label: string; onClick: () => void; icon: string }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} className="foam-button grid size-9 place-items-center">
      <svg aria-hidden viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8">
        <path d={icon} />
      </svg>
    </button>
  );
}
