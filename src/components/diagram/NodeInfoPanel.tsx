"use client";

import { RefChip } from "@/components/results/RefChip";
import { ToolLogo } from "@/components/ToolLogo";
import type { NodeInfo } from "./nodeInfo";
import { kindStyle, primaryLogoId } from "./parts";

/** Diyagramda tıklanan küpün/kartın ayrıntı paneli. */
export function NodeInfoPanel({ info, runtime, onClose }: { info: NodeInfo; runtime?: string; onClose: () => void }) {
  const { node } = info;
  const color = kindStyle[node.kind].color;
  const logo = primaryLogoId(node, runtime);
  const isGate = node.kind === "gate" || node.gate;

  return (
    <aside
      className="absolute left-3 top-3 z-20 flex max-h-[calc(100%-1.5rem)] w-[340px] flex-col overflow-hidden rounded-xl border border-line bg-panel/97 shadow-paper backdrop-blur"
      role="dialog"
      aria-label={`${node.label} ayrıntıları`}
    >
      <div className="flex items-start gap-3 border-b border-line p-4" style={{ background: `linear-gradient(135deg, ${color}1a, transparent 70%)` }}>
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-panel shadow-paper ring-1 ring-line">
          {logo ? <ToolLogo id={logo} size={22} /> : <span className="font-mono text-sm font-bold" style={{ color }}>{kindStyle[node.kind].icon}</span>}
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-[10px] font-semibold uppercase tracking-wider" style={{ color }}>
            {info.kindLabel}
            {isGate && <span className="ml-2 rounded bg-gate/15 px-1 text-gate">kapı</span>}
          </div>
          <h4 className="font-display text-lg font-semibold leading-tight">{node.label}</h4>
          {node.sublabel && <div className="mt-0.5 text-xs text-muted">{node.sublabel}</div>}
        </div>
        <button onClick={onClose} aria-label="Paneli kapat" className="-mr-1 -mt-1 rounded p-1 text-muted hover:bg-panel-2 hover:text-text">
          ✕
        </button>
      </div>

      <div className="space-y-4 overflow-y-auto p-4 text-sm">
        {info.description && <p className="leading-relaxed text-muted">{info.description}</p>}

        {info.facts.length > 0 && (
          <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
            {info.facts.map(([k, v]) => (
              <div key={k}>
                <dt className="text-[10px] uppercase tracking-wider text-muted">{k}</dt>
                <dd className="font-medium">{v}</dd>
              </div>
            ))}
          </dl>
        )}

        {info.tools.length > 0 && (
          <section>
            <h5 className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-muted">Araçlar</h5>
            <ul className="space-y-2">
              {info.tools.map((t) => (
                <li key={t.id} className="rounded-lg bg-panel-2/60 p-2.5 ring-1 ring-line">
                  <div className="flex items-center gap-2">
                    <ToolLogo id={t.id} size={16} />
                    <span className="font-medium">{t.name}</span>
                    <span
                      className={`ml-auto rounded px-1.5 py-0.5 text-[10px] ${
                        t.owned ? "bg-env/15 text-env" : "border border-dashed border-accent/60 text-accent-deep"
                      }`}
                    >
                      {t.owned ? "mevcut" : "öneri"}
                    </span>
                  </div>
                  {t.category && <div className="mt-0.5 pl-6 text-[11px] text-muted">{t.category}</div>}
                  {t.docs.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1 pl-6">
                      {t.docs.map((d) => (
                        <RefChip key={d.resource} r={d} />
                      ))}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}

        {(info.before.length > 0 || info.after.length > 0) && (
          <section className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <h5 className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-muted">Önce</h5>
              {info.before.length ? info.before.map((b) => <div key={b}>← {b}</div>) : <div className="text-muted">—</div>}
            </div>
            <div>
              <h5 className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-muted">Sonra</h5>
              {info.after.length ? info.after.map((a) => <div key={a}>→ {a}</div>) : <div className="text-muted">—</div>}
            </div>
          </section>
        )}

        {info.refs.length > 0 && (
          <section>
            <h5 className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-muted">Neden / kaynak</h5>
            <ul className="space-y-2">
              {info.refs.map((r) => (
                <li key={r.resource} className="text-xs leading-relaxed">
                  <RefChip r={r} /> <span className="text-muted">{r.why}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </aside>
  );
}
