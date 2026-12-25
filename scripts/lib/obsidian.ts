/**
 * Kaynak kütüphanesini bir Obsidian klasörüyle eşitler. Yalnızca verilen klasöre dokunur ve not silmez.
 * Eşleştirme sırası: `archoptima_id` özelliği, sonra link.
 */
import fs from "node:fs";
import path from "node:path";
import YAML from "yaml";
import { resourceCategoryLabels, resourceTypeLabels, accessLabels } from "../../src/lib/labels";
import { ResourceSchema, type Catalog, type Resource } from "../../src/lib/schema";

export const FOLDER = "ArchOptima Kaynaklar";
export const INDEX = "Kaynaklar.md";
export const INBOX = "Yeni kaynaklar.md";
const DEFAULT_SUMMARY = "Obsidian'dan eklendi; özeti henüz yazılmadı.";
const START = "<!-- archoptima:başla (bu bölüm eşitlemede yenilenir) -->";
const END = "<!-- archoptima:bitir -->";
const INBOX_TEXT = `# Yeni kaynaklar

Her satıra bir kaynak ekle, sonra projede \`npm run obsidian:sync\` çalıştır.
Biçim: \`- [Başlık](https://adres)\`

`;

type CatalogResource = Catalog["resources"][string];
type Props = Record<string, unknown>;
type Note = { file: string; props: Props; body: string };
export type SyncResult = { added: Resource[]; matched: string[]; created: number; updated: number; problems: string[] };

/** Aynı sayfanın farklı yazılışlarını birleştirir (www, sondaki /, izleme parametreleri). */
export function urlKey(raw: string): string {
  const u = new URL(raw);
  for (const k of [...u.searchParams.keys()]) if (/^(utm_|fbclid|gclid)/.test(k)) u.searchParams.delete(k);
  return u.hostname.replace(/^www\./, "") + u.pathname.replace(/\/+$/, "") + u.search + u.hash;
}

const TR: Record<string, string> = { ç: "c", ğ: "g", ı: "i", ö: "o", ş: "s", ü: "u" };
export const slug = (s: string) =>
  s.toLocaleLowerCase("tr").replace(/[çğıöşü]/g, (c) => TR[c]).normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-").slice(0, 60).replace(/^-+|-+$/g, "") || "kaynak";

/** Obsidian bağlantılarını ve dosya sistemini bozan karakterleri çıkarır. */
export const noteName = (title: string) =>
  title.replace(/[\\/:|]/g, " - ").replace(/[*?"<>#^[\]]/g, "").replace(/\s+/g, " ").trim().replace(/^\.+/, "").slice(0, 120).trim() || "Kaynak";

export function parseNote(text: string): { props: Props; body: string } {
  const m = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(text);
  if (!m) return { props: {}, body: text };
  const props: unknown = YAML.parse(m[1]);
  if (props !== null && (typeof props !== "object" || Array.isArray(props))) throw new Error("not özellikleri okunamadı");
  return { props: (props ?? {}) as Props, body: text.slice(m[0].length) };
}

/** `- [Başlık](https://...)` satırları; kod içindeki örnekler sayılmaz. */
export const parseLinks = (text: string) =>
  [...text.matchAll(/^\s*[-*]\s+(?:\[[ xX]\]\s+)?\[(.+?)\]\((https?:\/\/(?:[^\s()]|\([^\s()]*\))+)\)/gm)].map((m) => ({ title: m[1].trim(), url: m[2] }));

const render = (props: Props, body: string) => `---\n${YAML.stringify(props, { lineWidth: 0 })}---\n${body}`;

function block(r: CatalogResource): string {
  const by = [r.authors?.join(", "), r.publisher, r.year].filter(Boolean).join(" · ");
  return [
    START,
    `# [${r.title.replace(/[[\]]/g, "\\$&")}](${r.url})`,
    ...(by ? [by] : []),
    r.summary.trim(),
    ...(r.keyPoints?.length ? [r.keyPoints.map((k) => `- **${k.section}** — ${k.note.trim()}`).join("\n")] : []),
    END,
  ].join("\n\n");
}

function withBlock(body: string, next: string): string {
  const a = body.indexOf(START);
  const b = body.indexOf(END);
  // İşaretler bozulmuşsa kullanıcının metnine dokunma, bölümü başa ekle.
  if (a < 0 || b < a) return `${next}\n\n${body.trim() ? body.replace(/^\s+/, "") : "## Notlarım\n"}`;
  return body.slice(0, a) + next + body.slice(b + END.length);
}

const walk = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).filter((e) => !e.name.startsWith(".")).flatMap((e) =>
    e.isDirectory() ? walk(path.join(dir, e.name)) : e.isFile() && e.name.endsWith(".md") ? [path.join(dir, e.name)] : []);

export function syncObsidian({ vault, resources, importFile, dryRun = false }: {
  vault: string;
  resources: Record<string, CatalogResource>;
  /** İçe alınan kaynakların yazıldığı YAML. */
  importFile: string;
  dryRun?: boolean;
}): SyncResult {
  const root = path.join(vault, FOLDER);
  const result: SyncResult = { added: [], matched: [], created: 0, updated: 0, problems: [] };
  const all: Record<string, CatalogResource> = { ...resources };
  const byUrl = new Map<string, string>();
  for (const r of Object.values(all)) if (!byUrl.has(urlKey(r.url))) byUrl.set(urlKey(r.url), r.id);

  const write = (file: string, text: string) => {
    const old = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : undefined;
    if (old === text) return;
    if (old === undefined) result.created++;
    else result.updated++;
    if (dryRun) return;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text);
  };

  /** Linki kütüphanede bulur, yoksa ekler; kaynağın id'sini döndürür. */
  const resolve = (title: string, url: string, props: Props, where: string): string | undefined => {
    let key: string;
    try {
      key = urlKey(url);
    } catch {
      result.problems.push(`${where}: geçersiz link`);
      return undefined;
    }
    const known = byUrl.get(key);
    if (known) {
      result.matched.push(known);
      return known;
    }
    const base = slug(title);
    let id = base;
    for (let i = 2; all[id]; i++) id = `${base}-${i}`;
    const topics = Array.isArray(props.topics) ? props.topics.map(String).filter(Boolean) : [];
    const parsed = ResourceSchema.safeParse({
      id, title, type: "article", url, access: "free-online",
      topics: topics.length ? topics : ["obsidian"],
      summary: typeof props.summary === "string" && props.summary.trim() ? props.summary.trim() : DEFAULT_SUMMARY,
    });
    if (!parsed.success) {
      result.problems.push(`${where}: ${parsed.error.issues.map((i) => `${i.path.join(".")} ${i.message}`).join("; ")}`);
      return undefined;
    }
    result.added.push(parsed.data);
    all[id] = { ...parsed.data, category: "obsidian" };
    byUrl.set(key, id);
    return id;
  };

  // Obsidian → kütüphane
  const notes = new Map<string, Note>();
  const taken = new Set<string>();
  for (const file of fs.existsSync(root) ? walk(root) : []) {
    const where = path.relative(root, file);
    taken.add(file.normalize("NFC").toLowerCase());
    if (where === INDEX || where === INBOX) continue;
    let note: Note;
    try {
      note = { file, ...parseNote(fs.readFileSync(file, "utf8")) };
    } catch (e) {
      result.problems.push(`${where}: ${(e as Error).message.split("\n")[0]}`);
      continue;
    }
    const own = note.props.archoptima_id;
    let id = typeof own === "string" && all[own] ? own : undefined;
    if (!id && typeof note.props.url === "string") {
      const title = typeof note.props.title === "string" && note.props.title.trim() ? note.props.title.trim() : path.basename(file, ".md");
      id = resolve(title, note.props.url, note.props, where);
    }
    if (!id) continue;
    if (notes.has(id)) result.problems.push(`${where}: "${all[id].title}" için ikinci not, atlandı`);
    else notes.set(id, note);
  }
  const inbox = path.join(root, INBOX);
  if (fs.existsSync(inbox)) for (const l of parseLinks(fs.readFileSync(inbox, "utf8"))) resolve(l.title, l.url, {}, INBOX);
  else write(inbox, INBOX_TEXT);

  if (result.added.length && !dryRun) {
    const old = fs.existsSync(importFile) ? (YAML.parse(fs.readFileSync(importFile, "utf8")) as { items: Resource[] }).items : [];
    fs.writeFileSync(importFile, `# Obsidian'dan içe alınan kaynaklar (npm run obsidian:sync)\n${YAML.stringify({ category: "obsidian", items: [...old, ...result.added] }, { lineWidth: 0 })}`);
  }

  // Kütüphane → Obsidian
  const files = new Map<string, string>();
  for (const r of Object.values(all)) {
    const note = notes.get(r.id);
    let file = note?.file;
    if (!file) {
      const dir = path.join(root, noteName(resourceCategoryLabels[r.category] ?? r.category));
      file = path.join(dir, `${noteName(r.title)}.md`);
      if (taken.has(file.normalize("NFC").toLowerCase())) file = path.join(dir, `${noteName(r.title)} (${r.id}).md`);
      taken.add(file.normalize("NFC").toLowerCase());
    }
    files.set(r.id, file);
    const props: Props = {
      ...note?.props, title: r.title, url: r.url, archoptima_id: r.id,
      type: resourceTypeLabels[r.type], access: accessLabels[r.access], topics: r.topics,
    };
    write(file, render(props, withBlock(note?.body ?? "", block(r))));
  }

  const groups = new Map<string, CatalogResource[]>();
  for (const r of Object.values(all)) groups.set(r.category, [...(groups.get(r.category) ?? []), r]);
  const cell = (s: string) => s.replace(/\|/g, "\\|").replace(/[[\]]/g, "\\$&");
  const index = [...groups].map(([cat, items]) => {
    const rows = items.map((r) => {
      const rel = path.relative(root, files.get(r.id)!).replace(/\.md$/, "").split(path.sep).join("/");
      return `| [${cell(r.title)}](${r.url}) | [[${FOLDER}/${rel}\\|Not]] |`;
    });
    return `## ${resourceCategoryLabels[cat] ?? cat} (${items.length})\n\n| Kaynak | Obsidian |\n| --- | --- |\n${rows.join("\n")}`;
  });
  write(path.join(root, INDEX), `# ArchOptima kaynakları\n\n${Object.keys(all).length} kaynak. Bu sayfa eşitlemede yeniden yazılır; yeni link için [[${FOLDER}/${INBOX.replace(".md", "")}|Yeni kaynaklar]] notunu kullan.\n\n${index.join("\n\n")}\n`);
  return result;
}
