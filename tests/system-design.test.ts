import { describe, expect, it } from "vitest";
import { catalog } from "@/lib/catalog/client";
import { canConnect, edgeSel, focusIds, freeCell, lintDesign, nodeSel, resolveSelection, toMermaid, type SdDraft } from "@/lib/sd/model";
import { sdLogos } from "@/lib/sd/logos";
import type { SdNode } from "@/lib/schema";

const designs = catalog.sdDesigns;
const tools = catalog.sdTools;
const n = (id: string, kind: SdNode["kind"], at: [number, number], t: string[] = []): SdNode => ({ id, kind, label: id, tools: t, at });

describe("sistem tasarımı kataloğu", () => {
  it("15–20 arası (en az 15) şablon var ve kimlikler benzersiz", () => {
    expect(designs.length).toBeGreaterThanOrEqual(15);
    expect(new Set(designs.map((d) => d.id)).size).toBe(designs.length);
  });

  it("kullanıcının örnek iki diyagramının karşılığı var: ölçeklenen web uygulaması ve URL kısaltıcı", () => {
    const web = designs.find((d) => d.id === "web-scale-out")!;
    const kinds = new Set(web.nodes.map((x) => x.kind));
    for (const k of ["client", "dns", "lb", "web", "service", "cache", "sql", "object", "queue", "worker"] as const) expect(kinds.has(k)).toBe(true);
    const url = designs.find((d) => d.id === "url-shortener")!;
    expect(url.nodes.map((x) => x.label)).toEqual(expect.arrayContaining(["Yazma API'si", "Okuma API'si", "Anahtar üretim servisi"]));
  });

  it("HAProxy, Ansible, RabbitMQ ve Kafka yerleştirilebilir ve en az bir şablonda kullanılıyor", () => {
    for (const t of ["haproxy", "ansible", "rabbitmq", "kafka"]) {
      expect(tools[t]).toBeDefined();
      expect(designs.some((d) => d.nodes.some((x) => x.tools.includes(t)))).toBe(true);
    }
  });

  it("her aracın logosu (ya da harf rozeti) var", () => {
    for (const id of Object.keys(tools)) expect(sdLogos[id], id).toBeDefined();
  });

  it("şablonlar kendi kurallarımızda hata ya da uyarı vermiyor", () => {
    for (const d of designs) {
      const bad = lintDesign(d, tools).filter((l) => l.level !== "info");
      expect(bad, d.id).toEqual([]);
    }
  });

  it("sektör örnekleri katalogdaki gerçek kaynaklara bağlı ve her tasarımın kaynağı var", () => {
    for (const d of designs) {
      expect(d.refs.length).toBeGreaterThan(0);
      for (const r of d.refs) expect(catalog.resources[r.resource], `${d.id} → ${r.resource}`).toBeDefined();
      for (const s of d.seenAt) expect(catalog.resources[s.resource], `${d.id} → ${s.resource}`).toBeDefined();
    }
  });
});

describe("tasarım kuralları", () => {
  const base: SdDraft = { title: "t", nodes: [n("c", "client", [0, 0]), n("app", "service", [1, 0]), n("db", "sql", [2, 0], ["postgresql"])], edges: [] };

  it("istemci veritabanına doğrudan bağlanırsa hata ve nedeni", () => {
    const l = lintDesign({ ...base, edges: [{ from: "c", to: "db", kind: "sync" }] }, tools);
    expect(l.some((x) => x.level === "error" && /doğrudan/.test(x.message))).toBe(true);
  });

  it("araç yanlış rolde kullanılırsa hata (PostgreSQL kuyruk olamaz)", () => {
    const l = lintDesign({ ...base, nodes: [...base.nodes, n("q", "queue", [3, 0], ["postgresql"])] }, tools);
    expect(l.some((x) => x.level === "error" && x.message.includes("PostgreSQL"))).toBe(true);
  });

  it("tüketicisi olmayan kuyruk uyarı verir; işçi bağlanınca uyarı kalkar", () => {
    const d: SdDraft = { ...base, nodes: [...base.nodes, n("q", "queue", [3, 0], ["rabbitmq"]), n("w", "worker", [4, 0])], edges: [{ from: "app", to: "q", kind: "async" }] };
    expect(lintDesign(d, tools).some((x) => x.level === "warn" && x.nodes.includes("q"))).toBe(true);
    const ok = { ...d, edges: [...d.edges, { from: "q", to: "w", kind: "async" as const }] };
    expect(lintDesign(ok, tools).some((x) => x.level === "warn" && x.nodes.includes("q"))).toBe(false);
  });

  it("bağlantı kuralları: kendine, tekrar ve istemciye bağlantı reddedilir, nedeni verilir", () => {
    const d = { ...base, edges: [{ from: "c", to: "app", kind: "sync" as const }] };
    expect(canConnect(d, "app", "app")).toMatchObject({ ok: false });
    expect(canConnect(d, "c", "app")).toMatchObject({ ok: false });
    const toClient = canConnect(d, "app", "c");
    expect(toClient.ok).toBe(false);
    if (!toClient.ok) expect(toClient.reason).toMatch(/İstemciye/);
    expect(canConnect(d, "app", "db")).toEqual({ ok: true });
  });

  it("seçim 2D ve 3D için aynı kimliklerle çözülür; bağlam komşuları içerir", () => {
    const d = { ...base, edges: [{ from: "c", to: "app", kind: "sync" as const }, { from: "app", to: "db", kind: "sync" as const }] };
    expect(resolveSelection(d, nodeSel("app"))).toMatchObject({ type: "node" });
    expect(resolveSelection(d, edgeSel(d.edges[1]))).toMatchObject({ type: "edge" });
    expect([...focusIds(d, nodeSel("app"))].sort()).toEqual(["app", "c", "db"]);
    expect(resolveSelection(d, "node:yok")).toBeNull();
  });

  it("yeni bileşen dolu hücreye konmaz; Mermaid dışa aktarımı tüm düğüm ve bağlantıları içerir", () => {
    expect(freeCell(base.nodes, [1, 0])).not.toEqual([1, 0]);
    const web = designs.find((d) => d.id === "web-scale-out")!;
    const m = toMermaid(web, tools);
    expect(m.split("\n").filter((l) => l.includes("-->") || l.includes("-.->")).length).toBe(web.edges.length);
  });
});
