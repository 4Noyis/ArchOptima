/**
 * Çeviri eksiksizliği: koddaki ve katalogdaki her Türkçe metnin İngilizcesi var mı,
 * çeviriye girmeyen metin kalmış mı? Tek alan için: I18N_ONLY=src/components/sd npx vitest run tests/i18n.test.ts
 */
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { barePath, hrefFor, makeT, type Dict } from "@/i18n/core";
import { loadCatalog } from "@/lib/catalog/load";
import { loadCatalogDict, localize } from "@/lib/catalog/localize";

const root = process.cwd();
const only = (process.env.I18N_ONLY ?? "src").split(",");
const read = (f: string): Dict => JSON.parse(fs.readFileSync(f, "utf8"));
const uiDir = path.join(root, "src/i18n/en");
const uiFiles = (fs.readdirSync(uiDir, { recursive: true }) as string[]).filter((f) => f.endsWith(".json"));
const ui: Dict = Object.assign({}, ...uiFiles.map((f) => read(path.join(uiDir, f))));

const TR_CHAR = /[çğıöşüÇĞİÖŞÜ]/;
const TR_WORD = /(^|[^\p{L}])(ve|bir|ile|veya|yok|var|hedef|ortam|sunucu|veri|kaynak|bulut|dalga|kart|kal|sat|ekle|kapat|sil|geri|sonra|sade|canl|oyun|hat|olay|neden|yeni|hata|uyar|okuma|yazma|kapasite|gecikme|istek|toplam|rahat|dahil|zorunlu|bilgi|durum|tamam|devam|orta|zor|kolay|uzman|dil|ara)(?=$|[^\p{L}])/iu;
const placeholders = (s: string) => [...new Set([...s.matchAll(/\{(\w+)(?:\|[^{}]*)?\}/g)].map((x) => x[1]))].sort().join(",");

type Found = { key: string; at: string };
const keys: Found[] = [];
const loose: Found[] = [];

function scan(file: string) {
  const src = ts.createSourceFile(file, fs.readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const at = (n: ts.Node) => `${path.relative(root, file)}:${src.getLineAndCharacterOfPosition(n.getStart()).line + 1}`;
  const visit = (n: ts.Node, mode: "" | "key" | "table") => {
    if (ts.isImportDeclaration(n) || ts.isTypeNode(n)) return;
    const fn = ts.isCallExpression(n) ? (ts.isIdentifier(n.expression) ? n.expression.text : ts.isPropertyAccessExpression(n.expression) ? n.expression.name.text : "") : "";
    if (ts.isCallExpression(n) && ["t", "m", "mAll"].includes(fn)) {
      n.arguments.forEach((a, i) => visit(a, i > 0 ? "" : fn === "mAll" ? "table" : "key"));
      return;
    }
    if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) {
      const s = n.text;
      if (mode === "key") keys.push({ key: s, at: at(n) });
      else if (mode === "table") {
        if (TR_CHAR.test(s) || TR_WORD.test(s)) keys.push({ key: s, at: at(n) });
      } else if (TR_CHAR.test(s) || (/\s/.test(s) && TR_WORD.test(s))) loose.push({ key: s, at: at(n) });
      return;
    }
    if (ts.isTemplateExpression(n)) {
      const s = [n.head.text, ...n.templateSpans.map((x) => x.literal.text)].join("…");
      if (mode === "key") loose.push({ key: `t(\`…\`) sabit olmalı: ${s}`, at: at(n) });
      else if (TR_CHAR.test(s) || TR_WORD.test(s)) loose.push({ key: s, at: at(n) });
      n.templateSpans.forEach((x) => visit(x.expression, ""));
      return;
    }
    if (ts.isJsxText(n)) {
      const s = n.text.trim();
      if (TR_CHAR.test(s) || TR_WORD.test(s) || (/\p{L}{3,}/u.test(s) && !/^(ArchOptima|AO|GitHub ↗|Mermaid|JSON|YAML|Esc|Enter|Delete|Tab|Home|CI\/CD)[\s.:·]*$/.test(s))) loose.push({ key: s, at: at(n) });
      return;
    }
    // Koşul ve karşılaştırmaların sol tarafı metin değildir: t(x === "a" ? "…" : "…")
    if (ts.isConditionalExpression(n)) {
      visit(n.condition, "");
      visit(n.whenTrue, mode);
      visit(n.whenFalse, mode);
      return;
    }
    const next = mode === "table" || (mode === "key" && (ts.isParenthesizedExpression(n) || ts.isBinaryExpression(n) || ts.isAsExpression(n))) ? mode : "";
    ts.forEachChild(n, (c) => visit(c, next));
  };
  visit(src, "");
}
const walk = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [path.join(dir, e.name)] : []));
walk(path.join(root, "src"))
  .filter((f) => {
    const rel = path.relative(root, f);
    return only.some((o) => rel.startsWith(o)) && !/^src\/(generated|i18n|lib\/catalog)/.test(rel);
  })
  .forEach(scan);
const show = (l: Found[]) => [...new Set(l.map((x) => `${x.at}  ${JSON.stringify(x.key)}`))];

describe("çeviri", () => {
  it("koddaki her metnin İngilizcesi var", () => {
    expect(show(keys.filter((k) => !ui[k.key]))).toEqual([]);
  });
  it("t() dışında kalmış metin yok", () => {
    expect(show(loose)).toEqual([]);
  });
  it("yer tutucular iki dilde aynı", () => {
    const bad = Object.entries({ ...ui, ...loadCatalogDict("en") }).filter(([a, b]) => placeholders(a) !== placeholders(b));
    expect(bad).toEqual([]);
  });
  it("İngilizce metinlerde Türkçe harf kalmamış", () => {
    const names = /Örnek|Türk|Ü/;
    expect(Object.entries({ ...ui, ...loadCatalogDict("en") }).filter(([, b]) => TR_CHAR.test(b.replace(/[öü]/g, "")) && !names.test(b))).toEqual([]);
  });
  it("aynı metin iki sözlükte farklı çevrilmemiş", () => {
    const seen = new Map<string, string>();
    const clash: string[] = [];
    for (const f of uiFiles)
      for (const [k, v] of Object.entries(read(path.join(uiDir, f)))) {
        if (seen.has(k) && seen.get(k) !== v) clash.push(`${k}: ${seen.get(k)} ≠ ${v} (${f})`);
        seen.set(k, v);
      }
    expect(clash).toEqual([]);
  });
  it("katalogdaki her metnin İngilizcesi var", () => {
    expect(localize(loadCatalog(), loadCatalogDict("en")).missing).toEqual([]);
  });
});

describe("dil adresleri ve doldurma", () => {
  it("Türkçe kökte, İngilizce /en altında", () => {
    expect([hrefFor("en", "/"), hrefFor("en", "/game"), hrefFor("tr", "/game")]).toEqual(["/en", "/en/game", "/game"]);
    expect([barePath("/en"), barePath("/en/system-design/x"), barePath("/engine")]).toEqual(["/", "/system-design/x", "/engine"]);
  });
  it("değişken ve çoğul", () => {
    const t = makeT({ "{n} uyarı": "{n} {n|warning|warnings}" });
    expect([t("{n} uyarı", { n: 1 }), t("{n} uyarı", { n: 2 }), t("{artifact} kalır")]).toEqual(["1 warning", "2 warnings", "{artifact} kalır"]);
  });
});
