/**
 * Hat sahnesi: 2D harita, 3D sahne ve sol paneldeki hat ağacı için TEK model.
 *
 * Öneri motorunun ürettiği hattan (rec.graph + rec.steps + rec.checks) türetilir,
 * yeni bilgi eklemez:
 *   bölge (zone)  → hattın bir aşaması / ortamı / kapısı  (graph düğümü)
 *   nesne (tool)  → o aşamadaki araç                        (düğümün araçları)
 *   akış  (flow)  → aşamalar arası veri / iş akışı          (graph kenarı)
 *
 * Seçim kimlikleri görünümden bağımsızdır; 2D ↔ 3D geçişinde aynı kimlik korunur:
 *   zone:<düğüm>   tool:<düğüm>:<araç>   flow:<kenar>
 */
import { m, tTr, type T } from "../../i18n/core";
import { laneColor } from "../theme";
import type { Check, EdgeKind, GraphNode, NodeKind, Recommendation } from "./types";

export const LANES = [
  { id: "ci", label: m("1 · CI — derleme, test ve kod güvenliği"), short: "CI", color: laneColor.ci },
  { id: "supply", label: m("2 · Paketleme ve tedarik zinciri"), short: m("Tedarik zinciri"), color: laneColor.supply },
  { id: "deploy", label: m("3 · Dağıtım ve ortam terfisi"), short: m("Dağıtım"), color: laneColor.deploy },
  { id: "operate", label: m("4 · İşletim"), short: m("İşletim"), color: laneColor.operate },
] as const;
export type LaneId = (typeof LANES)[number]["id"];

const SUPPLY_STAGES = new Set(["container-build", "package", "image-scan", "sbom", "sign", "publish", "gitops-update"]);

export function laneOf(n: Pick<GraphNode, "kind" | "stageId">): LaneId {
  if (n.kind === "operate") return "operate";
  if (n.kind === "env" || n.kind === "cd" || n.kind === "gate") return "deploy";
  if (n.kind === "repo" || n.kind === "registry" || (n.stageId && SUPPLY_STAGES.has(n.stageId))) return "supply";
  return "ci";
}

/**
 * Araç durumu. İki durum vardır ve karıştırılmaz:
 *   declared     → kullanıcı formda seçti (beyan); kurulu/yapılandırılmış olduğu doğrulanmadı
 *   recommended  → formda bu aşama için araç yok; katalogdaki aşama varsayılanı öneriliyor
 * "Doğrulanmış" durum yoktur: ArchOptima kanıt doğrulamaz.
 */
export type ToolStatus = "declared" | "recommended";

export type SceneTool = {
  id: string;
  toolId: string;
  name: string;
  zoneId: string;
  status: ToolStatus;
  /** Araç bu aşamayı asıl görevi olmayan bir yeteneğiyle dolduruyor (yapılandırıldığı varsayıldı). */
  assumed: boolean;
};

export type SceneZone = {
  id: string;
  nodeId: string;
  kind: NodeKind;
  label: string;
  sublabel?: string;
  lane: LaneId;
  order: number;
  gate: boolean;
  stageId?: string;
  /** Motorun aşama için verdiği girdi / çıktı; yoksa boş (uydurulmaz). */
  input?: string;
  output?: string;
  /** env-gate aşamasının bağlı olduğu ortam. */
  env?: string;
  isProd: boolean;
  tools: SceneTool[];
};

export type SceneFlow = {
  id: string;
  edgeId: string;
  from: string;
  to: string;
  kind: EdgeKind;
  label?: string;
  /** Kaynak aşamanın çıktısı ve hedef aşamanın girdisi (motorda tanımlıysa); birleştirilmez. */
  sourceOutput?: string;
  targetInput?: string;
};

export type PipelineScene = {
  zones: SceneZone[];
  tools: SceneTool[];
  flows: SceneFlow[];
  lanes: { id: LaneId; label: string; short: string; color: string; zoneIds: string[] }[];
};

export type SceneItem =
  | { type: "zone"; item: SceneZone }
  | { type: "tool"; item: SceneTool }
  | { type: "flow"; item: SceneFlow };

export const zoneId = (nodeId: string) => `zone:${nodeId}`;
export const toolSelId = (nodeId: string, toolId: string) => `tool:${nodeId}:${toolId}`;
export const flowId = (edgeId: string) => `flow:${edgeId}`;

export function buildScene(rec: Recommendation, t: T = tTr): PipelineScene {
  const stepOf = new Map(rec.steps.map((s) => [s.stageId, s]));
  const envs = rec.graph.nodes.filter((n) => n.kind === "env");
  const prodNode = envs[envs.length - 1]?.id;

  const zones: SceneZone[] = [...rec.graph.nodes]
    .sort((a, b) => a.order - b.order)
    .map((n) => {
      const step = n.stageId ? stepOf.get(n.stageId) : undefined;
      const id = zoneId(n.id);
      return {
        id,
        nodeId: n.id,
        kind: n.kind,
        label: n.label,
        sublabel: n.sublabel,
        lane: laneOf(n),
        order: n.order,
        gate: !!(n.gate || n.kind === "gate"),
        stageId: n.stageId,
        input: step?.input,
        output: step?.output,
        env: step?.env,
        isProd: n.id === prodNode,
        tools: n.tools.map((tool) => ({
          id: toolSelId(n.id, tool.id),
          toolId: tool.id,
          name: tool.name,
          zoneId: id,
          status: tool.owned ? "declared" : "recommended",
          assumed: !!tool.assumed,
        })),
      };
    });

  const zoneByNode = new Map(zones.map((z) => [z.nodeId, z]));
  const flows: SceneFlow[] = rec.graph.edges.map((e) => {
    const a = zoneByNode.get(e.source);
    const b = zoneByNode.get(e.target);
    return {
      id: flowId(e.id),
      edgeId: e.id,
      from: zoneId(e.source),
      to: zoneId(e.target),
      kind: e.kind,
      label: e.label,
      sourceOutput: a?.output,
      targetInput: b?.input,
    };
  });

  return {
    zones,
    tools: zones.flatMap((z) => z.tools),
    flows,
    lanes: LANES.map((l) => ({ ...l, label: t(l.label), short: t(l.short), zoneIds: zones.filter((z) => z.lane === l.id).map((z) => z.id) })).filter(
      (l) => l.zoneIds.length > 0,
    ),
  };
}

export function findItem(scene: PipelineScene, id: string | null): SceneItem | null {
  if (!id) return null;
  if (id.startsWith("zone:")) {
    const z = scene.zones.find((x) => x.id === id);
    return z ? { type: "zone", item: z } : null;
  }
  if (id.startsWith("tool:")) {
    const t = scene.tools.find((x) => x.id === id);
    return t ? { type: "tool", item: t } : null;
  }
  const f = scene.flows.find((x) => x.id === id);
  return f ? { type: "flow", item: f } : null;
}

/** Seçimin haritada/sahnede odaklanacağı bölge(ler)in düğüm kimlikleri. */
export function focusNodes(scene: PipelineScene, id: string | null): string[] {
  const it = findItem(scene, id);
  if (!it) return [];
  if (it.type === "zone") return [it.item.nodeId];
  if (it.type === "tool") return [it.item.zoneId.slice(5)];
  return [it.item.from.slice(5), it.item.to.slice(5)];
}

/** Bir seçimle doğrudan ilgili önkoşul / varsayımlar (rec.checks içinden; yenisi üretilmez). */
export function checksFor(rec: Recommendation, scene: PipelineScene, id: string | null, t: T = tTr): Check[] {
  void t; // Koşul metinleri rec.checks içinde zaten çevrilmiş gelir.
  const it = findItem(scene, id);
  if (!it) return [];
  const ids = new Set<string>();
  const pick = (pred: (c: Check) => boolean) => rec.checks.filter(pred).forEach((c) => ids.add(c.id));
  if (it.type === "tool") {
    const z = scene.zones.find((x) => x.id === it.item.zoneId);
    if (z?.stageId) ids.add(`capability-${z.stageId}-${it.item.toolId}`);
  } else if (it.type === "zone") {
    const z = it.item;
    if (z.stageId) pick((c) => c.id.startsWith(`capability-${z.stageId}-`));
    if (z.stageId === "dast") ids.add("dast-env");
    if (z.stageId === "sign" || z.stageId === "package" || z.stageId === "container-build") ids.add("signed-artifact");
    if (z.kind === "env" || z.kind === "cd") ["cluster", "windows-nodes", "servers", "targets"].forEach((x) => ids.add(x));
  }
  return rec.checks.filter((c) => ids.has(c.id));
}

/**
 * Bir bölgenin hatta neden bulunduğu — yalnızca motorun bildiği gerçeklerden.
 * Bilinmeyen gerekçe uydurulmaz.
 */
export function zoneRationale(rec: Recommendation, z: SceneZone, t: T = tTr): string[] {
  const out: string[] = [];
  switch (z.kind) {
    case "source":
      out.push(t("Her hattın başlangıcıdır: commit ve pull request hattı tetikler."));
      break;
    case "ci":
      out.push(t("Aşamaları sırayla çalıştıran CI orkestratörüdür."));
      break;
    case "env":
      out.push(t("Formda tanımladığınız ortam (terfi sırası: {envs}).", { envs: rec.environments.map((e) => e.name).join(" → ") }));
      if (z.isProd) out.push(t("Sıradaki son ortam olduğu için prod kabul edilir."));
      break;
    case "repo":
      out.push(t("GitOps (pull) modelinde ortamların istenen durumunu tutar."));
      break;
    default:
      break;
  }
  if (z.nodeId.startsWith("approval-"))
    out.push(t("Bu ortam, desenin onay gerektiren ortamları arasında; geçiş insan onayıyla yapılır."));
  if (z.stageId) {
    if (z.stageId === "package" && rec.delivery.artifact.kind === "package")
      out.push(t("Konteyner kullanılmayan hedefte ({target}) artefaktı üretmek için hatta eklendi.", { target: rec.delivery.runtimeLabel }));
    else out.push(t("\"{pattern}\" deseninin hat tanımında yer alır.", { pattern: rec.pattern.name }));
    if (z.env) out.push(t("\"{env}\" ortamından sonra çalışır (motorun yerleştirdiği ortam).", { env: z.env }));
    if (z.gate) out.push(t("Kapıdır: başarısız olursa hat durur."));
  }
  return out;
}
