"use client";

import { ReactFlowProvider } from "@xyflow/react";
import dynamic from "next/dynamic";
import { useMemo, useRef, useState, useSyncExternalStore } from "react";
import { ToolLogo } from "@/components/ToolLogo";
import type { ViewApi } from "@/components/diagram/viewApi";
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
import { SdFlow2D } from "./SdFlow2D";

const SdScene3D = dynamic(() => import("./SdScene3D"), {
  ssr: false,
  loading: () => <SceneLoading />,
});

function SceneLoading() {
  const t = useT();
  return <div className="grid h-full place-items-center text-sm text-muted">{t("3D sahne yükleniyor…")}</div>;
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

export function SdWorkspace({
  template,
  tools,
  resources,
  storageKey,
  startEditing = false,
}: {
  template: SdDesign | null;
  tools: Record<string, SdTool>;
  resources: Record<string, ResourceLite>;
  storageKey: string;
  startEditing?: boolean;
}) {
  const t = useT();
  const initial = useMemo<SdDraft>(() => (template ? { title: template.title, nodes: template.nodes, edges: template.edges } : { title: t("Yeni sistem tasarımı"), nodes: [], edges: [] }), [template, t]);
  const { draft, save, reset, changed } = useDraft(storageKey, initial);
  const reduced = useReduced();
  // Düzenleme 2D haritada yapılır; boş tuval doğrudan 2D açılır.
  const [view, setView] = useState<"2d" | "3d" | null>(startEditing ? "2d" : null);
  const effView = view ?? (reduced ? "2d" : "3d");
  const [motion, setMotion] = useState<boolean | null>(null);
  const animated = motion ?? !reduced;
  const [editing, setEditing] = useState(startEditing);
  const [selected, setSelected] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>(template ? "about" : "selection");
  const [newKind, setNewKind] = useState<SdEdgeKind>("sync");
  const [status, setStatus] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const api = useRef<ViewApi | null>(null);

  const focus = useMemo(() => focusIds(draft, selected), [draft, selected]);
  const lints = useMemo(() => lintDesign(draft, tools, t), [draft, tools, t]);
  const flagged = useMemo(() => new Set(lints.filter((l) => l.level !== "info").flatMap((l) => l.nodes)), [lints]);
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
    a.download = `${(template?.id ?? t("sistem-tasarimi")).replace(/[^a-z0-9-]/gi, "-")}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const counts = { error: lints.filter((l) => l.level === "error").length, warn: lints.filter((l) => l.level === "warn").length };

  return (
    <div
      className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_380px]"
      onKeyDown={(e) => {
        const el = e.target as HTMLElement;
        if (e.key === "Escape" && selected && !["INPUT", "SELECT", "TEXTAREA"].includes(el.tagName)) select(null);
      }}
    >
      {/* ---------------- Tuval ---------------- */}
      <section aria-label={t("Tasarım tuvali")} className="min-w-0">
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <Toggle label={t("Görünüm")} value={effView} options={[["2d", t("2D harita")], ["3d", t("3D fabrika")]]} onChange={(v) => setView(v as "2d" | "3d")} />
          <Toggle label={t("Hareket")} value={animated ? "on" : "off"} options={[["on", t("Canlı")], ["off", t("Durgun")]]} onChange={(v) => setMotion(v === "on")} />
          <button
            type="button"
            onClick={() => {
              setEditing((e) => !e);
              if (!editing && effView === "3d") setView("2d");
            }}
            aria-pressed={editing}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold ring-1 transition focus-visible:outline-2 focus-visible:outline-accent ${editing ? "bg-accent text-white ring-accent" : "bg-panel text-text ring-line hover:bg-panel-2"}`}
          >
            {editing ? t("✓ Düzenleme açık") : t("✎ Düzenle")}
          </button>
          <div className="ml-auto flex items-center gap-1" role="group" aria-label={t("Yakınlaştırma")}>
            <SmallBtn label={t("Yakınlaştır")} onClick={() => api.current?.zoomIn()}>
              +
            </SmallBtn>
            <SmallBtn label={t("Uzaklaştır")} onClick={() => api.current?.zoomOut()}>
              −
            </SmallBtn>
            <SmallBtn label={t("Tümünü sığdır")} onClick={() => api.current?.fit()}>
              ⤢
            </SmallBtn>
          </div>
        </div>

        {editing && (
          <div className="mb-2 rounded-xl bg-panel p-2.5 shadow-paper ring-1 ring-line">
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-text">{t("Bileşen ekle")}</p>
              <label className="flex items-center gap-1.5 text-xs text-muted">
                {t("Yeni bağlantı türü")}
                <select value={newKind} onChange={(e) => setNewKind(e.target.value as SdEdgeKind)} className="rounded-md border border-line bg-card px-1.5 py-0.5 text-xs text-text">
                  {sdEdgeKinds.map((k) => (
                    <option key={k} value={k}>
                      {t(edgeMeta[k].label)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {KIND_ORDER.map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => addNode(k)}
                  title={t(kindMeta[k].hint)}
                  className="flex items-center gap-1.5 rounded-md bg-card px-2 py-1 text-xs text-text ring-1 ring-line hover:ring-accent focus-visible:outline-2 focus-visible:outline-accent"
                >
                  <span className="h-2.5 w-2.5 rounded-sm" style={{ background: kindMeta[k].color }} aria-hidden />
                  {t(kindMeta[k].label)}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="notebook relative h-[min(72vh,680px)] min-h-[440px] overflow-hidden rounded-2xl shadow-paper ring-1 ring-line">
          {draft.nodes.length === 0 ? (
            <div className="grid h-full place-items-center p-6 text-center text-sm text-muted">
              <div>
                <p className="font-semibold text-text">{t("Tuval boş.")}</p>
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

        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted">
          {sdEdgeKinds.map((k) => (
            <span key={k} className="flex items-center gap-1" title={t(edgeMeta[k].hint)}>
              <svg width="22" height="6" aria-hidden>
                <line x1="0" y1="3" x2="22" y2="3" stroke={edgeMeta[k].color} strokeWidth="2.5" strokeDasharray={edgeMeta[k].dashed ? "4 3" : undefined} />
              </svg>
              {t(edgeMeta[k].label)}
            </span>
          ))}
          <span className="ml-auto flex flex-wrap gap-2">
            <button type="button" onClick={copyMermaid} className="underline decoration-dotted hover:text-text">
              {copied ? t("Kopyalandı ✓") : t("Mermaid olarak kopyala")}
            </button>
            <button type="button" onClick={downloadJson} className="underline decoration-dotted hover:text-text">
              {t("JSON indir")}
            </button>
            {changed && (
              <button
                type="button"
                onClick={() => {
                  if (window.confirm(template ? t("Bu tarayıcıdaki değişiklikler silinip şablona dönülsün mü?") : t("Bu tarayıcıdaki tasarım silinsin mi?"))) {
                    reset();
                    setSelected(null);
                  }
                }}
                className="underline decoration-dotted hover:text-text"
              >
                {template ? t("Şablona dön") : t("Temizle")}
              </button>
            )}
          </span>
        </div>
        <p role="status" aria-live="polite" className={`mt-1 min-h-[1.25rem] text-xs ${status?.tone === "error" ? "font-semibold text-[#a04020]" : "text-muted"}`}>
          {status?.text ?? (changed ? t("Değişiklikleriniz yalnız bu tarayıcıda saklanıyor.") : "")}
        </p>
      </section>

      {/* ---------------- Yan panel ---------------- */}
      <aside className="min-w-0 rounded-2xl bg-panel shadow-paper ring-1 ring-line lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto">
        <div role="tablist" aria-label="Panel" className="flex border-b border-line px-2 pt-2 text-xs">
          {(
            [
              ["selection", t("Seçim")],
              ["check", counts.error + counts.warn ? t("Denetim ({n})", { n: counts.error + counts.warn }) : t("Denetim")],
              ["about", t("Şablon")],
              ["industry", t("Sektörde")],
            ] as [Tab, string][]
          ).map(([id, l]) => (
            <button
              key={id}
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={`-mb-px rounded-t-md border-b-2 px-2.5 py-1.5 font-semibold focus-visible:outline-2 focus-visible:outline-accent ${tab === id ? "border-accent text-accent-deep" : "border-transparent text-muted hover:text-text"}`}
            >
              {l}
            </button>
          ))}
        </div>
        <div className="p-4 text-sm" role="tabpanel">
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
          {tab === "about" && <AboutPanel template={template} draft={draft} editing={editing} onTitle={(title) => update({ title })} resources={resources} />}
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
        <p className="text-muted">{t("Haritada ya da 3D sahnede bir bileşene veya bağlantıya tıklayın. Klavyeyle: aşağıdaki listeden seçin.")}</p>
        <ul className="space-y-1" aria-label={t("Bileşenler")}>
          {draft.nodes.map((n) => (
            <li key={n.id}>
              <button type="button" onClick={() => onSelect(nodeSel(n.id))} className="flex w-full items-center gap-2 rounded-md px-2 py-1 text-left hover:bg-panel-2 focus-visible:outline-2 focus-visible:outline-accent">
                <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: kindMeta[n.kind].color }} aria-hidden />
                <span className="truncate">{n.label}</span>
                <span className="ml-auto shrink-0 text-[11px] text-muted">{t(kindMeta[n.kind].short)}</span>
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
        <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">{t("Bağlantı")}</p>
        <p className="font-semibold">
          <button className="underline decoration-dotted" onClick={() => onSelect(nodeSel(e.from))}>
            {a?.label}
          </button>{" "}
          →{" "}
          <button className="underline decoration-dotted" onClick={() => onSelect(nodeSel(e.to))}>
            {b?.label}
          </button>
        </p>
        <p className="text-xs text-muted">
          <b style={{ color: edgeMeta[e.kind].color }}>{t(edgeMeta[e.kind].label)}:</b> {t(edgeMeta[e.kind].hint)}
          {e.label && <> {t("Etiket: “{label}”.", { label: e.label })}</>}
        </p>
        {editing && (
          <fieldset className="space-y-2">
            <legend className="text-xs font-semibold">{t("Türü (birini seçin)")}</legend>
            <div className="flex flex-wrap gap-1.5">
              {sdEdgeKinds.map((kind) => (
                <label key={kind} className={`cursor-pointer rounded-md px-2 py-1 text-xs ring-1 ${e.kind === kind ? "bg-accent text-white ring-accent" : "bg-card ring-line"}`}>
                  <input type="radio" name="edge-kind" className="sr-only" checked={e.kind === kind} onChange={() => setEdge({ kind })} />
                  {t(edgeMeta[kind].label)}
                </label>
              ))}
            </div>
            <label className="block text-xs">
              {t("Etiket")}
              <input value={e.label ?? ""} onChange={(ev) => setEdge({ label: ev.target.value || undefined })} className="mt-0.5 w-full rounded-md border border-line bg-card px-2 py-1 text-sm" />
            </label>
            <div className="flex gap-2">
              <button
                type="button"
                className="rounded-md bg-card px-2 py-1 text-xs ring-1 ring-line hover:bg-panel-2"
                onClick={() => {
                  const rest = { ...draft, edges: draft.edges.filter((x) => edgeKey(x) !== k) };
                  const c = canConnect(rest, e.to, e.from, t);
                  if (!c.ok) return window.alert(t("Yön çevrilemez: {reason}", { reason: c.reason }));
                  const next = { ...e, from: e.to, to: e.from };
                  updateEdges([...rest.edges, next]);
                  onSelect(edgeSel(next));
                }}
              >
                {t("⇄ Yönü çevir")}
              </button>
              <button
                type="button"
                className="rounded-md bg-card px-2 py-1 text-xs text-[#a04020] ring-1 ring-line hover:bg-panel-2"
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
        <button type="button" onClick={() => onSelect(null)} className="block text-xs text-muted underline decoration-dotted">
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
    <div className="space-y-3">
      <p className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: m.color }}>
        {t(m.label)}
        {(n.replicas ?? 1) > 1 && <span className="ml-1 font-mono text-muted">×{n.replicas}</span>}
      </p>
      {editing ? (
        <label className="block text-xs">
          {t("Ad")}
          <input value={n.label} onChange={(e) => updateNode(n.id, { label: e.target.value })} className="mt-0.5 w-full rounded-md border border-line bg-card px-2 py-1 text-sm font-semibold" />
        </label>
      ) : (
        <h3 className="font-display text-lg font-semibold leading-tight">{n.label}</h3>
      )}
      <p className="text-xs text-muted">{t(m.hint)}</p>
      {n.note && <p className="rounded-md bg-sand px-2 py-1 text-xs">{n.note}</p>}

      {editing && (
        <div className="grid grid-cols-2 gap-2">
          <label className="block text-xs">
            {t("Tür")}
            <select
              value={n.kind}
              onChange={(e) => {
                const kind = e.target.value as SdKind;
                const keep = n.tools.filter((id) => tools[id]?.kinds.includes(kind));
                updateNode(n.id, { kind, tools: keep });
              }}
              className="mt-0.5 w-full rounded-md border border-line bg-card px-1.5 py-1 text-sm"
            >
              {KIND_ORDER.map((k) => (
                <option key={k} value={k}>
                  {t(kindMeta[k].label)}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-xs">
            {t("Örnek sayısı")}
            <input type="number" min={1} max={9} value={n.replicas ?? 1} onChange={(e) => updateNode(n.id, { replicas: Math.min(9, Math.max(1, Number(e.target.value) || 1)) })} className="mt-0.5 w-full rounded-md border border-line bg-card px-2 py-1 text-sm" />
          </label>
        </div>
      )}

      <div>
        <p className="mb-1 text-xs font-semibold">{editing ? t("Araçlar (birden fazla seçebilirsiniz)") : t("Yaygın gerçekleştirmeler")}</p>
        {editing ? (
          <>
            <ul className="space-y-1">
              {allowed.map((tool) => {
                const on = n.tools.includes(tool.id);
                return (
                  <li key={tool.id}>
                    <label className={`flex cursor-pointer items-start gap-2 rounded-md px-2 py-1 ring-1 ${on ? "bg-accent-soft ring-accent" : "ring-line hover:bg-panel-2"}`} title={tool.benefits.join(" · ")}>
                      <input type="checkbox" checked={on} onChange={() => updateNode(n.id, { tools: on ? n.tools.filter((x) => x !== tool.id) : [...n.tools, tool.id] })} className="mt-1 accent-[#c0623f]" />
                      <ToolLogo logo={sdLogo(tool.id, t)} size={16} className="mt-0.5" />
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold">{tool.name}</span>
                        <span className="block text-[11px] text-muted">{tool.summary}</span>
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
            <p className="mt-1 text-[11px] text-muted">{t("Yalnız bu türe uygun araçlar listelenir; ör. RabbitMQ bir veritabanı, PostgreSQL bir kuyruk olarak seçilemez.")}</p>
          </>
        ) : n.tools.length ? (
          <ul className="space-y-1.5">
            {n.tools.map((id) => {
              const tool = tools[id];
              return (
                <li key={id} className="rounded-md bg-card px-2 py-1.5 ring-1 ring-line">
                  <span className="flex items-center gap-1.5 text-sm font-semibold">
                    <ToolLogo logo={sdLogo(id, t)} size={15} />
                    {tool?.name ?? id}
                    {tool?.openSource && <span className="rounded bg-sand px-1 text-[10px] font-normal text-muted">{t("açık kaynak")}</span>}
                  </span>
                  {tool && <span className="block text-[11px] text-muted">{tool.benefits.join(" · ")}</span>}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-xs text-muted">{t("Araç seçilmedi.")}</p>
        )}
        {!editing && n.tools.length > 1 && <p className="mt-1 text-[11px] text-muted">{t("Bunlar seçeneklerdir; birlikte kullanılmaları gerekmez.")}</p>}
      </div>

      <div>
        <p className="mb-1 text-xs font-semibold">{t("Bağlantılar")}</p>
        {ins.length + outs.length === 0 && <p className="text-xs text-muted">{t("Bağlantı yok.")}</p>}
        <ul className="space-y-1 text-xs">
          {ins.map((e) => (
            <li key={edgeKey(e)}>
              <button type="button" onClick={() => onSelect(edgeSel(e))} className="w-full rounded px-1.5 py-0.5 text-left hover:bg-panel-2">
                ← <b>{byId.get(e.from)?.label}</b> <span className="text-muted">({t(edgeMeta[e.kind].label)}{e.label ? `: ${e.label}` : ""})</span>
              </button>
            </li>
          ))}
          {outs.map((e) => (
            <li key={edgeKey(e)}>
              <button type="button" onClick={() => onSelect(edgeSel(e))} className="w-full rounded px-1.5 py-0.5 text-left hover:bg-panel-2">
                → <b>{byId.get(e.to)?.label}</b> <span className="text-muted">({t(edgeMeta[e.kind].label)}{e.label ? `: ${e.label}` : ""})</span>
              </button>
            </li>
          ))}
        </ul>
        {editing && (
          <div className="mt-2 flex gap-1.5">
            <label className="sr-only" htmlFor="sd-connect">
              {t("Bağlanacak bileşen")}
            </label>
            <select id="sd-connect" value={target} onChange={(e) => setTarget(e.target.value)} className="min-w-0 flex-1 rounded-md border border-line bg-card px-1.5 py-1 text-xs">
              <option value="">{t("Bağlanacak bileşen…")}</option>
              {draft.nodes
                .filter((x) => x.id !== n.id)
                .map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.label}
                  </option>
                ))}
            </select>
            <button type="button" disabled={!target} onClick={() => connect(n.id, target) && setTarget("")} className="rounded-md bg-accent px-2 py-1 text-xs font-semibold text-white disabled:opacity-40">
              {t("Bağla →")}
            </button>
          </div>
        )}
      </div>

      <LintList lints={nodeLints} />

      {editing && (
        <button type="button" onClick={() => removeNode(n.id)} className="rounded-md bg-card px-2 py-1 text-xs text-[#a04020] ring-1 ring-line hover:bg-panel-2">
          {t("Bileşeni sil")}
        </button>
      )}
      <button type="button" onClick={() => onSelect(null)} className="block text-xs text-muted underline decoration-dotted">
        {t("Seçimi kaldır (Esc)")}
      </button>
    </div>
  );
}

const lintStyle = mAll({
  error: { icon: "⛔", cls: "bg-[#f6e0d8] text-[#7a2e14]", label: "Yapılmamalı" },
  warn: { icon: "▲", cls: "bg-[#f5ead2] text-[#6d4c12]", label: "Dikkat" },
  info: { icon: "ℹ", cls: "bg-sand text-text", label: "Not" },
});

function LintList({ lints }: { lints: ReturnType<typeof lintDesign> }) {
  const t = useT();
  if (!lints.length) return null;
  return (
    <ul className="space-y-1.5">
      {lints.map((l, i) => (
        <li key={i} className={`rounded-md px-2 py-1.5 text-xs ${lintStyle[l.level].cls}`}>
          <b>
            {lintStyle[l.level].icon} {t(lintStyle[l.level].label)}:
          </b>{" "}
          {l.message}
        </li>
      ))}
    </ul>
  );
}

function CheckPanel({ lints, draft, onSelect }: { lints: ReturnType<typeof lintDesign>; draft: SdDraft; onSelect: (id: string | null) => void }) {
  const t = useT();
  return (
    <div className="space-y-3">
      <p className="text-xs text-muted">
        {t("Yaygın tasarım hataları için kural tabanlı denetim. Bu bir doğrulama değildir: kapasite, maliyet ve gerçek yük ölçülmez. Kurallar taslaktır.")}
      </p>
      {!lints.length && <p className="rounded-md bg-[#e4eedc] px-2 py-1.5 text-xs text-[#36502b]">{t("Bu kurallarla bir sorun bulunmadı.")}</p>}
      <ul className="space-y-1.5">
        {lints.map((l, i) => (
          <li key={i} className={`rounded-md px-2 py-1.5 text-xs ${lintStyle[l.level].cls}`}>
            <b>
              {lintStyle[l.level].icon} {t(lintStyle[l.level].label)}:
            </b>{" "}
            {l.message}
            {l.nodes.length > 0 && (
              <span className="mt-1 flex flex-wrap gap-1">
                {l.nodes.map((id) => (
                  <button key={id} type="button" onClick={() => onSelect(nodeSel(id))} className="rounded bg-panel/80 px-1.5 text-[11px] underline decoration-dotted">
                    {draft.nodes.find((n) => n.id === id)?.label ?? id}
                  </button>
                ))}
              </span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function RefLink({ r, res }: { r: { resource: string; section?: string; why: string }; res?: ResourceLite }) {
  const t = useT();
  return (
    <li className="text-xs">
      {res ? (
        <a href={res.url} target="_blank" rel="noreferrer" className="font-semibold text-accent-deep underline decoration-dotted">
          {res.title}
        </a>
      ) : (
        <b>{r.resource}</b>
      )}
      {r.section && <span className="text-muted"> {t("— bölüm: “{section}”", { section: r.section })}</span>}
      <span className="block text-muted">{r.why}</span>
    </li>
  );
}

function AboutPanel({ template, draft, editing, onTitle, resources }: { template: SdDesign | null; draft: SdDraft; editing: boolean; onTitle: (t: string) => void; resources: Record<string, ResourceLite> }) {
  const t = useT();
  return (
    <div className="space-y-4">
      {editing ? (
        <label className="block text-xs">
          {t("Tasarım adı")}
          <input value={draft.title} onChange={(e) => onTitle(e.target.value)} className="mt-0.5 w-full rounded-md border border-line bg-card px-2 py-1 text-sm font-semibold" />
        </label>
      ) : (
        <h2 className="font-display text-lg font-semibold leading-tight">{draft.title}</h2>
      )}
      {!template && <p className="text-xs text-muted">{t("Boş tasarım. Galerideki şablonlar gereksinimler, kararlar ve kaynaklarla gelir.")}</p>}
      {template && (
        <>
          <p className="text-sm">{template.summary}</p>
          <div>
            <p className="mb-1 text-xs font-semibold">{t("İşlevsel gereksinimler")}</p>
            <ul className="list-disc space-y-0.5 pl-4 text-xs">
              {template.requirements.functional.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          </div>
          <div>
            <p className="mb-1 text-xs font-semibold">{t("İşlevsel olmayan gereksinimler")}</p>
            <ul className="list-disc space-y-0.5 pl-4 text-xs">
              {template.requirements.nonFunctional.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          </div>
          <div>
            <p className="mb-1 text-xs font-semibold">{t("Kilit kararlar ve ödünleşimler")}</p>
            <ul className="space-y-1.5">
              {template.decisions.map((d) => (
                <li key={d.title} className="rounded-md bg-card px-2 py-1.5 text-xs ring-1 ring-line">
                  <b>{d.title}.</b> {d.why}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="mb-1 text-xs font-semibold">{t("Kaynaklar")}</p>
            <ul className="space-y-1.5">
              {template.refs.map((r) => (
                <RefLink key={r.resource + (r.section ?? "")} r={r} res={resources[r.resource]} />
              ))}
            </ul>
          </div>
          <p className="text-[11px] text-muted">
            {t("Taslak (uzman incelemesi bekliyor) · {owner} · {date}. Çizim ArchOptima'nın kendi genel modelidir; kaynaklardaki diyagramların kopyası değildir.", { owner: template.review.owner ?? "", date: template.review.date ?? "" })}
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
    <div className="space-y-4">
      <div>
        <p className="mb-1 text-xs font-semibold">{t("Şirketler bunu nasıl kullanıyor?")}</p>
        {template?.seenAt.length ? (
          <ul className="space-y-2">
            {template.seenAt.map((s) => {
              const r = resources[s.resource];
              return (
                <li key={s.company + s.resource} className="rounded-md bg-card px-2 py-1.5 text-xs ring-1 ring-line">
                  <b>
                    {s.company} ({s.year})
                  </b>
                  <span className="block">{s.note}</span>
                  {r && (
                    <a href={r.url} target="_blank" rel="noreferrer" className="mt-0.5 block text-accent-deep underline decoration-dotted">
                      {r.title}
                      {r.publisher ? ` — ${r.publisher}` : ""}
                    </a>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-xs text-muted">{t("Bu şablon için doğrulanmış bir şirket yazısı henüz eklenmedi. Yalnız kaynağını okuyup doğruladığımız örnekleri gösteriyoruz.")}</p>
        )}
        <p className="mt-1 text-[11px] text-muted">{t("Notlar yazıların yayımlandığı yıla aittir; şirketlerin bugünkü mimarisi farklı olabilir.")}</p>
      </div>
      <div>
        <p className="mb-1 text-xs font-semibold">{t("Bu tasarımdaki araçlar")}</p>
        {used.length ? (
          <ul className="space-y-1.5">
            {used.map((tool) => (
              <li key={tool.id} className="text-xs">
                <span className="flex items-center gap-1.5 font-semibold">
                  <ToolLogo logo={sdLogo(tool.id, t)} size={14} />
                  {tool.name}
                  <span className="font-normal text-muted">· {tool.kinds.map((k) => t(kindMeta[k].short)).join(", ")}</span>
                </span>
                <span className="block text-muted">{tool.summary}</span>
                {tool.docs.map((d) => resources[d]).filter(Boolean).map((r) => (
                  <a key={r!.id} href={r!.url} target="_blank" rel="noreferrer" className="block text-accent-deep underline decoration-dotted">
                    {r!.title}
                  </a>
                ))}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-muted">{t("Henüz araç seçilmedi.")}</p>
        )}
      </div>
      <LocaleLink href="/resources" className="block text-xs text-accent-deep underline decoration-dotted">
        {t("Tüm kaynaklar → Kaynak kütüphanesi")}
      </LocaleLink>
    </div>
  );
}

/* ------------------------------------------------------------------ */

function Toggle({ label, value, options, onChange }: { label: string; value: string; options: [string, string][]; onChange: (v: string) => void }) {
  return (
    <div className="flex rounded-lg bg-panel-2 p-0.5 shadow-paper ring-1 ring-line" role="radiogroup" aria-label={label}>
      {options.map(([v, l]) => (
        <button
          key={v}
          type="button"
          role="radio"
          aria-checked={value === v}
          onClick={() => onChange(v)}
          className={`rounded-md px-3 py-1 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-accent ${value === v ? "bg-panel text-accent-deep shadow-paper ring-1 ring-line" : "text-muted hover:text-text"}`}
        >
          {l}
        </button>
      ))}
    </div>
  );
}

function SmallBtn({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} className="grid h-7 w-7 place-items-center rounded-md bg-panel text-sm ring-1 ring-line hover:bg-panel-2 focus-visible:outline-2 focus-visible:outline-accent">
      {children}
    </button>
  );
}
