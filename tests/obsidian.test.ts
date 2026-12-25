import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import YAML from "yaml";
import { loadCatalog } from "../src/lib/catalog/load";
import { FOLDER, INBOX, INDEX, noteName, parseLinks, syncObsidian, urlKey } from "../scripts/lib/obsidian";
import { ResourceFileSchema } from "../src/lib/schema";

const resources = loadCatalog().resources;
let tmp: string, vault: string, importFile: string;
beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), "obs-"));
  vault = path.join(tmp, "vault");
  importFile = path.join(tmp, "obsidian.yaml");
  fs.mkdirSync(vault);
});
afterEach(() => fs.rmSync(tmp, { recursive: true, force: true }));

const run = (extra = {}) => syncObsidian({ vault, resources, importFile, ...extra });
const at = (...p: string[]) => path.join(vault, FOLDER, ...p);
const argo = () => at("Teslimat & araç dokümanları", "Argo CD Documentation.md");

describe("Obsidian eşitlemesi", () => {
  it("her kaynağa bir not açar, ikinci çalıştırmada hiçbir şey değiştirmez", () => {
    const first = run();
    expect(first.created).toBe(Object.keys(resources).length + 2);
    expect(first.problems).toEqual([]);
    expect(run()).toMatchObject({ created: 0, updated: 0, added: [], problems: [] });
    const index = fs.readFileSync(at(INDEX), "utf8");
    for (const r of Object.values(resources)) expect(index).toContain(`](${r.url})`);
  });

  it("kullanıcının notunu, özelliğini ve taşıdığı dosyayı korur", () => {
    run();
    const moved = at("Favoriler.md");
    fs.writeFileSync(argo(), fs.readFileSync(argo(), "utf8").replace("title:", "puan: 5\ntitle:") + "\nbenim notum");
    fs.renameSync(argo(), moved);
    const changed = { ...resources, "argocd-docs": { ...resources["argocd-docs"], summary: "Yenilenmiş özet metni burada." } };
    run({ resources: changed });
    const text = fs.readFileSync(moved, "utf8");
    expect(text).toContain("benim notum");
    expect(text).toContain("puan: 5");
    expect(text).toContain("Yenilenmiş özet metni burada.");
    expect(fs.existsSync(argo())).toBe(false);
  });

  it("yeni linkleri içe alır, bilinen linki eşleştirir, bozuk olanı bildirir", () => {
    run();
    fs.appendFileSync(at(INBOX), `- [Yeni Yazı](https://example.com/yazi)\n- [Argo](${resources["argocd-docs"].url}?utm_source=x)\n- [Güvensiz](http://example.com/a)\n`);
    fs.writeFileSync(at("Kendi notum.md"), "---\nurl: https://example.com/not\ntopics: [go]\n---\nmetnim");
    const r = run();
    expect(r.added.map((a) => a.id).sort()).toEqual(["kendi-notum", "yeni-yazi"]);
    expect(r.matched).toEqual(["argocd-docs"]);
    expect(r.problems).toHaveLength(1);
    expect(fs.readFileSync(at("Kendi notum.md"), "utf8")).toContain("metnim");
    const file = ResourceFileSchema.parse(YAML.parse(fs.readFileSync(importFile, "utf8")));
    expect(file.items).toHaveLength(2);
    const next = { ...resources, ...Object.fromEntries(file.items.map((i) => [i.id, { ...i, category: file.category }])) };
    expect(run({ resources: next })).toMatchObject({ added: [], created: 0, updated: 0 });
  });

  it("deneme modunda yazmaz ve klasör dışına dokunmaz", () => {
    fs.writeFileSync(path.join(vault, "Özel.md"), "---\nurl: https://example.com/ozel\n---\n");
    expect(run({ dryRun: true }).added).toEqual([]);
    expect(fs.readdirSync(vault)).toEqual(["Özel.md"]);
  });

  it("link ve not adı kuralları", () => {
    expect(urlKey("https://www.a.com/x/?utm_source=b")).toBe(urlKey("https://a.com/x"));
    expect(noteName("CI/CD: A [b] #1?")).toBe("CI - CD - A b 1");
    expect(parseLinks("- [A](https://a.com/x_(y))\n`- [B](https://b.com)`")).toEqual([{ title: "A", url: "https://a.com/x_(y)" }]);
  });
});
