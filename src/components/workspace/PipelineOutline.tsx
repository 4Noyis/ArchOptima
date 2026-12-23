"use client";

import { ToolLogo } from "@/components/ToolLogo";
import { useT } from "@/i18n/context";
import type { PipelineScene } from "@/lib/engine/scene";
import { kindStyle } from "../diagram/parts";
import { StatusBadge } from "./SelectionDetail";

/**
 * Hat ağacı: şerit → bölge (aşama) → nesne (araç). Haritadaki her öğenin
 * klavyeyle erişilebilir karşılığıdır; seçim 2D/3D ile ortaktır.
 */
export function PipelineOutline({
  scene,
  selected,
  onSelect,
}: {
  scene: PipelineScene;
  selected: string | null;
  onSelect: (id: string) => void;
}) {
  const t = useT();
  const declared = scene.tools.filter((tool) => tool.status === "declared").length;
  return (
    <div className="space-y-4">
      <p className="text-xs text-muted">
        {t(
          "{zones} bölge · {tools} araç ({declared} beyan, {recommended} öneri) · {flows} bağlantı. Bir öğe seçince haritada ortalanır ve ayrıntısı açılır.",
          { zones: scene.zones.length, tools: scene.tools.length, declared, recommended: scene.tools.length - declared, flows: scene.flows.length },
        )}
      </p>
      {scene.lanes.map((lane) => (
        <section key={lane.id} aria-labelledby={`lane-${lane.id}`}>
          <h3 id={`lane-${lane.id}`} className="mb-1 font-mono text-[10px] font-semibold uppercase tracking-[0.12em]" style={{ color: lane.color }}>
            {t(lane.label)}
          </h3>
          <ul className="space-y-0.5 border-l-2 pl-2" style={{ borderColor: `${lane.color}55` }}>
            {lane.zoneIds.map((zid) => {
              const z = scene.zones.find((x) => x.id === zid)!;
              const on = selected === z.id;
              return (
                <li key={z.id}>
                  <button
                    onClick={() => onSelect(z.id)}
                    aria-current={on ? "true" : undefined}
                    className={`flex w-full items-center gap-2 rounded-md px-1.5 py-1 text-left text-[13px] focus-visible:outline-2 focus-visible:outline-accent ${
                      on ? "bg-accent-deep text-white" : "hover:bg-panel-2"
                    }`}
                  >
                    <span className="w-4 text-center font-mono text-[10px]" style={{ color: on ? undefined : kindStyle[z.kind].color }} aria-hidden>
                      {kindStyle[z.kind].icon}
                    </span>
                    <span className="flex-1 truncate">{z.label}</span>
                    {z.env && <span className={`text-[10px] ${on ? "text-white/80" : "text-env"}`}>@{z.env}</span>}
                    {z.gate && <span className={`text-[10px] ${on ? "text-white/80" : "text-gate"}`} title={t("kapı")}>◆</span>}
                  </button>
                  {z.tools.length > 0 && (
                    <ul className="ml-6 space-y-0.5">
                      {z.tools.map((tool) => {
                        const ton = selected === tool.id;
                        return (
                          <li key={tool.id}>
                            <button
                              onClick={() => onSelect(tool.id)}
                              aria-current={ton ? "true" : undefined}
                              className={`flex w-full items-center gap-1.5 rounded px-1.5 py-0.5 text-left text-xs focus-visible:outline-2 focus-visible:outline-accent ${
                                ton ? "bg-accent-deep text-white" : "text-muted hover:bg-panel-2 hover:text-text"
                              }`}
                            >
                              <ToolLogo id={tool.toolId} size={12} />
                              <span className="flex-1 truncate">{tool.name}</span>
                              {tool.assumed && <span title={t("yan yetenek; doğrulanmalı")}>?</span>}
                              {!ton && <StatusBadge status={tool.status} />}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
