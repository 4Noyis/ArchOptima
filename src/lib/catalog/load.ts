/**
 * YAML katalogunu diskten okur, şemaya göre doğrular ve referans bütünlüğünü
 * kontrol eder. Yalnızca Node tarafında (script ve testlerde) kullanılır;
 * uygulama derlenmiş `src/generated/catalog.json` dosyasını okur.
 */
import fs from "node:fs";
import path from "node:path";
import YAML from "yaml";
import { z } from "zod";
import {
  PatternSchema,
  ResourceFileSchema,
  StageSchema,
  CompatRuleSchema,
  DesignBlockSchema,
  SdDesignSchema,
  SdToolSchema,
  TechGuidanceSchema,
  TechnologySchema,
  type Catalog,
} from "../schema";

const readYaml = (file: string): unknown =>
  YAML.parse(fs.readFileSync(file, "utf8"));

const yamlFiles = (dir: string) =>
  fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".yaml") || f.endsWith(".yml"))
    .sort()
    .map((f) => path.join(dir, f));

export class CatalogError extends Error {
  constructor(public problems: string[]) {
    super(`Katalog doğrulaması başarısız:\n- ${problems.join("\n- ")}`);
  }
}

function parse<T>(schema: z.ZodType<T>, data: unknown, where: string, problems: string[]): T | undefined {
  const r = schema.safeParse(data);
  if (!r.success) {
    for (const issue of r.error.issues) {
      problems.push(`${where} → ${issue.path.join(".")}: ${issue.message}`);
    }
    return undefined;
  }
  return r.data;
}

export function loadCatalog(root = process.cwd()): Catalog {
  const problems: string[] = [];
  const catalog: Catalog = { resources: {}, technologies: {}, stages: {}, patterns: [], techRules: [], compat: [], design: [], sdTools: {}, sdDesigns: [] };

  // Kaynaklar
  for (const file of yamlFiles(path.join(root, "resources"))) {
    const data = parse(ResourceFileSchema, readYaml(file), path.relative(root, file), problems);
    for (const item of data?.items ?? []) {
      if (catalog.resources[item.id]) problems.push(`Kaynak id tekrar ediyor: ${item.id}`);
      catalog.resources[item.id] = { ...item, category: data!.category };
    }
  }

  // Teknolojiler
  const techFile = path.join(root, "catalog", "technologies.yaml");
  const techs = parse(
    z.object({ technologies: z.array(TechnologySchema) }),
    readYaml(techFile),
    "catalog/technologies.yaml",
    problems,
  );
  for (const t of techs?.technologies ?? []) {
    if (catalog.technologies[t.id]) problems.push(`Teknoloji id tekrar ediyor: ${t.id}`);
    catalog.technologies[t.id] = t;
  }

  // Aşamalar
  const guidance = parse(
    TechGuidanceSchema,
    readYaml(path.join(root, "catalog", "tech-guidance.yaml")),
    "catalog/tech-guidance.yaml",
    problems,
  );
  if (guidance) {
    for (const [id, benefits] of Object.entries(guidance.benefits)) {
      if (catalog.technologies[id]) catalog.technologies[id].benefits = benefits;
      else problems.push(`catalog/tech-guidance.yaml: bilinmeyen teknoloji "${id}" (benefits)`);
    }
    catalog.techRules = guidance.rules;
  }

  const compat = parse(
    z.object({ rules: z.array(CompatRuleSchema) }),
    readYaml(path.join(root, "catalog", "compatibility.yaml")),
    "catalog/compatibility.yaml",
    problems,
  );
  catalog.compat = compat?.rules ?? [];

  const design = parse(
    z.object({ blocks: z.array(DesignBlockSchema) }),
    readYaml(path.join(root, "catalog", "system-design.yaml")),
    "catalog/system-design.yaml",
    problems,
  );
  catalog.design = design?.blocks ?? [];

  // Sistem tasarımı: araçlar ve şablonlar
  const sdTools = parse(
    z.object({ tools: z.array(SdToolSchema) }),
    readYaml(path.join(root, "catalog", "system-design", "tools.yaml")),
    "catalog/system-design/tools.yaml",
    problems,
  );
  for (const t of sdTools?.tools ?? []) {
    if (catalog.sdTools[t.id]) problems.push(`Sistem tasarımı aracı tekrar ediyor: ${t.id}`);
    catalog.sdTools[t.id] = t;
  }
  for (const file of yamlFiles(path.join(root, "catalog", "system-design", "designs"))) {
    const d = parse(SdDesignSchema, readYaml(file), path.relative(root, file), problems);
    if (!d) continue;
    if (path.basename(file).replace(/\.ya?ml$/, "") !== d.id) problems.push(`${path.relative(root, file)}: dosya adı tasarım id'si ile aynı olmalı (${d.id})`);
    catalog.sdDesigns.push(d);
  }

  const stages = parse(
    z.object({ stages: z.array(StageSchema) }),
    readYaml(path.join(root, "catalog", "stages.yaml")),
    "catalog/stages.yaml",
    problems,
  );
  for (const s of stages?.stages ?? []) {
    if (catalog.stages[s.id]) problems.push(`Aşama id tekrar ediyor: ${s.id}`);
    catalog.stages[s.id] = s;
  }

  // Desenler
  for (const file of yamlFiles(path.join(root, "catalog", "patterns"))) {
    const p = parse(PatternSchema, readYaml(file), path.relative(root, file), problems);
    if (!p) continue;
    if (path.basename(file).replace(/\.ya?ml$/, "") !== p.id) {
      problems.push(`${path.relative(root, file)}: dosya adı desen id'si ile aynı olmalı (${p.id})`);
    }
    catalog.patterns.push(p);
  }

  problems.push(...checkIntegrity(catalog));
  if (problems.length) throw new CatalogError(problems);
  return catalog;
}

/** Tüm çapraz referansların (kaynak, teknoloji, aşama id'leri) var olduğunu doğrular. */
export function checkIntegrity(c: Catalog): string[] {
  const out: string[] = [];
  const res = (id: string, where: string) => {
    if (!c.resources[id]) out.push(`${where}: bilinmeyen kaynak "${id}"`);
  };
  const tech = (id: string, where: string) => {
    if (!c.technologies[id]) out.push(`${where}: bilinmeyen teknoloji "${id}"`);
  };

  for (const t of Object.values(c.technologies)) {
    t.docs.forEach((d) => res(d, `teknoloji ${t.id}`));
    if (t.primary && !t.slots.includes(t.primary)) {
      out.push(`teknoloji ${t.id}: primary "${t.primary}" slots içinde değil`);
    }
  }
  for (const t of Object.values(c.technologies)) {
    if (!t.benefits.length) out.push(`teknoloji ${t.id}: catalog/tech-guidance.yaml içinde faydası yazılmamış`);
  }
  for (const r of c.techRules) {
    r.recommend.forEach((t) => tech(t, `öneri kuralı ${r.id}`));
    r.refs.forEach((x) => res(x.resource, `öneri kuralı ${r.id}`));
  }
  for (const r of c.compat) {
    r.refs.forEach((x) => res(x.resource, `uyumluluk kuralı ${r.id}`));
    r.when.forEach((w) => {
      const m = /^!?tech:(.+)$/.exec(w);
      if (m) tech(m[1], `uyumluluk kuralı ${r.id}`);
    });
  }
  for (const t of Object.values(c.sdTools)) t.docs.forEach((d) => res(d, `sistem tasarımı aracı ${t.id}`));
  for (const d of c.sdDesigns) {
    const where = `sistem tasarımı ${d.id}`;
    const ids = new Set<string>();
    const cells = new Set<string>();
    for (const n of d.nodes) {
      if (ids.has(n.id)) out.push(`${where}: düğüm id tekrar ediyor (${n.id})`);
      ids.add(n.id);
      const cell = n.at.join(",");
      if (cells.has(cell)) out.push(`${where}: ${n.id} başka bir düğümle aynı hücrede (${cell})`);
      cells.add(cell);
      for (const t of n.tools) {
        const tool = c.sdTools[t];
        if (!tool) out.push(`${where}: bilinmeyen araç "${t}" (${n.id})`);
        else if (!tool.kinds.includes(n.kind)) out.push(`${where}: ${tool.name} "${n.kind}" türünde kullanılamaz (${n.id})`);
      }
    }
    for (const e of d.edges) {
      if (!ids.has(e.from) || !ids.has(e.to)) out.push(`${where}: bağlantı bilinmeyen düğüme gidiyor (${e.from} → ${e.to})`);
    }
    d.refs.forEach((x) => res(x.resource, where));
    d.seenAt.forEach((x) => res(x.resource, `${where} (${x.company})`));
  }
  for (const b of c.design) {
    b.refs.forEach((x) => res(x.resource, `tasarım yapı taşı ${b.id}`));
    b.seenAt.forEach((x) => res(x.resource, `tasarım yapı taşı ${b.id} (${x.company})`));
  }
  for (const s of Object.values(c.stages)) {
    s.references.forEach((r) => res(r.resource, `aşama ${s.id}`));
    s.defaults.forEach((d) => d.tools.forEach((t) => tech(t, `aşama ${s.id} defaults`)));
  }
  for (const p of c.patterns) {
    p.references.forEach((r) => res(r.resource, `desen ${p.id}`));
    p.fit.signals.forEach((sig) => sig.refs.forEach((r) => res(r, `desen ${p.id} sinyal`)));
    p.delivery.stages.forEach((s) => {
      if (!c.stages[s]) out.push(`desen ${p.id}: bilinmeyen aşama "${s}"`);
    });
  }
  return out;
}
