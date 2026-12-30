/**
 * YAML katalogunu diskten okur, şemaya göre doğrular ve referans bütünlüğünü
 * kontrol eder. Yalnızca Node tarafında (script ve testlerde) kullanılır;
 * uygulama derlenmiş `src/generated/catalog.json` dosyasını okur.
 */
import fs from "node:fs";
import path from "node:path";
import YAML from "yaml";
import { z } from "zod";
import { ResourceFileSchema, SdDesignSchema, SdToolSchema, type Catalog } from "../schema";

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
  const catalog: Catalog = { resources: {}, sdTools: {}, sdDesigns: [] };

  // Kaynaklar
  for (const file of yamlFiles(path.join(root, "resources"))) {
    const data = parse(ResourceFileSchema, readYaml(file), path.relative(root, file), problems);
    for (const item of data?.items ?? []) {
      if (catalog.resources[item.id]) problems.push(`Kaynak id tekrar ediyor: ${item.id}`);
      catalog.resources[item.id] = { ...item, category: data!.category };
    }
  }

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

  problems.push(...checkIntegrity(catalog));
  if (problems.length) throw new CatalogError(problems);
  return catalog;
}

/** Tüm çapraz referansların (kaynak, araç ve düğüm id'leri) var olduğunu doğrular. */
export function checkIntegrity(c: Catalog): string[] {
  const out: string[] = [];
  const res = (id: string, where: string) => {
    if (!c.resources[id]) out.push(`${where}: bilinmeyen kaynak "${id}"`);
  };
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
  return out;
}
