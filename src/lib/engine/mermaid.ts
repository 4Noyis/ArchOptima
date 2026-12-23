import { tTr, type T } from "../../i18n/core";
import type { Graph, GraphNode } from "./types";

const esc = (s: string) => s.replace(/"/g, "'").replace(/[<>]/g, "");

const shape = (n: GraphNode, text: string) => {
  switch (n.kind) {
    case "gate":
      return `{{"${text}"}}`;
    case "registry":
    case "repo":
      return `[("${text}")]`;
    case "env":
      return `(["${text}"])`;
    case "operate":
      return `>"${text}"]`;
    default:
      return `["${text}"]`;
  }
};

/**
 * Çizgeyi düz (animasyonsuz) bir Mermaid akış şemasına çevirir.
 * Dokümana, wiki'ye veya PR açıklamasına yapıştırılabilir.
 */
export function toMermaid(graph: Graph, title?: string, t: T = tTr): string {
  const lines: string[] = [];
  if (title) lines.push("---", `title: ${esc(title)}`, "---");
  lines.push("flowchart LR");
  const ids = new Map(graph.nodes.map((n, i) => [n.id, `n${i}`]));

  for (const n of graph.nodes) {
    const tools = n.tools.map((tool) => (tool.owned ? tool.name : `${tool.name}*`)).join(", ");
    const text = [n.label, n.sublabel, tools].filter((x): x is string => !!x).map(esc).join("<br/>");
    lines.push(`  ${ids.get(n.id)}${shape(n, text)}`);
  }
  for (const e of graph.edges) {
    const a = ids.get(e.source);
    const b = ids.get(e.target);
    const arrow = e.kind === "sync" || e.kind === "monitor" ? "-.->" : e.kind === "promote" ? "==>" : "-->";
    lines.push(e.label ? `  ${a} ${arrow}|${esc(e.label)}| ${b}` : `  ${a} ${arrow} ${b}`);
  }

  const cls: Record<string, string[]> = {};
  graph.nodes.forEach((n) => (cls[n.kind] ??= []).push(ids.get(n.id)!));
  const styles: Record<string, string> = {
    gate: "fill:#fff4e5,stroke:#d97706",
    env: "fill:#e8f5e9,stroke:#2e7d32",
    cd: "fill:#ede7f6,stroke:#5e35b1",
    registry: "fill:#e3f2fd,stroke:#1565c0",
    operate: "fill:#fce4ec,stroke:#ad1457",
  };
  for (const [k, v] of Object.entries(cls)) {
    if (styles[k]) lines.push(`  classDef ${k} ${styles[k]}`, `  class ${v.join(",")} ${k}`);
  }
  lines.push("", `%% * = ${t("ArchOptima tarafından önerilen (mevcut olmayan) araç")}`);
  return lines.join("\n");
}
