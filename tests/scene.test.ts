/**
 * Ortak hat sahnesi: 2D ve 3D'nin tek kaynağı. Motorun hattıyla birebir tutarlı
 * olmalı, durumları karıştırmamalı ve bilgi uydurmamalı.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { loadCatalog } from "@/lib/catalog/load";
import { recommend } from "@/lib/engine/recommend";
import { buildScene, checksFor, findItem, focusNodes, zoneRationale } from "@/lib/engine/scene";
import { examples } from "@/lib/examples";
import { ProfileSchema, type Catalog } from "@/lib/schema";
import { scenarios } from "./fixtures/scenarios";

let catalog: Catalog;
beforeAll(() => {
  catalog = loadCatalog();
});

const allRecs = () =>
  [...scenarios.map((s) => s.profile), ...examples.map((e) => e.profile)].flatMap(
    (p) => recommend(ProfileSchema.parse(p), catalog).recommendations,
  );

describe("hat sahnesi", () => {
  it("her bölge bir çizge düğümü, her akış bir çizge kenarıdır (ekleme / eksik yok)", () => {
    for (const rec of allRecs()) {
      const scene = buildScene(rec);
      expect(scene.zones.map((z) => z.nodeId).sort()).toEqual(rec.graph.nodes.map((n) => n.id).sort());
      expect(scene.flows.map((f) => f.edgeId).sort()).toEqual(rec.graph.edges.map((e) => e.id).sort());
      const zoneIds = new Set(scene.zones.map((z) => z.id));
      for (const f of scene.flows) {
        expect(zoneIds.has(f.from)).toBe(true);
        expect(zoneIds.has(f.to)).toBe(true);
      }
      // Her şerit en az bir bölge içerir ve her bölge tam bir şeritte.
      expect(scene.lanes.flatMap((l) => l.zoneIds).sort()).toEqual([...zoneIds].sort());
    }
  });

  it("araç durumları motorla aynı: beyan edilen = formda seçilen, önerilen = seçilmeyen", () => {
    for (const s of scenarios) {
      const profile = ProfileSchema.parse(s.profile);
      for (const rec of recommend(profile, catalog).recommendations)
        for (const t of buildScene(rec).tools) {
          expect(t.status === "declared").toBe(profile.technologies.includes(t.toolId));
          if (t.status === "recommended") expect(t.assumed).toBe(false);
        }
    }
  });

  it("aşama girdi/çıktısı ve ortamı motorun adımından gelir; adımı olmayan bölgede uydurulmaz", () => {
    for (const rec of allRecs()) {
      const steps = new Map(rec.steps.map((s) => [s.stageId, s]));
      for (const z of buildScene(rec).zones) {
        const step = z.stageId ? steps.get(z.stageId) : undefined;
        expect(z.input).toBe(step?.input);
        expect(z.output).toBe(step?.output);
        expect(z.env).toBe(step?.env);
      }
    }
  });

  it("DAST bölgesi, motorun seçtiği ortamdan çıkan akışa bağlıdır (2D/3D ve tablo aynı)", () => {
    for (const rec of allRecs()) {
      const scene = buildScene(rec);
      const dast = scene.zones.find((z) => z.stageId === "dast");
      if (!dast) continue;
      const env = scene.zones.find((z) => z.kind === "env" && z.label === dast.env)!;
      expect(env).toBeTruthy();
      expect(scene.flows.some((f) => f.from === env.id && f.to === dast.id)).toBe(true);
    }
  });

  it("seçim kimlikleri bulunur, odak düğümleri ve ilgili kontroller yalnız rec.checks'ten gelir", () => {
    const rec = recommend(ProfileSchema.parse(scenarios.find((s) => s.id === "go-node-iis-pci")!.profile), catalog)
      .recommendations.find((r) => r.pattern.id === "devsecops-supply-chain")!;
    const scene = buildScene(rec);
    for (const id of [...scene.zones, ...scene.tools, ...scene.flows].map((x) => x.id)) {
      expect(findItem(scene, id)).not.toBeNull();
      expect(focusNodes(scene, id).length).toBeGreaterThan(0);
      for (const c of checksFor(rec, scene, id)) expect(rec.checks).toContain(c);
    }
    expect(findItem(scene, "zone:yok")).toBeNull();
    const dast = scene.zones.find((z) => z.stageId === "dast")!;
    expect(checksFor(rec, scene, dast.id).map((c) => c.id)).toContain("dast-env");
    expect(zoneRationale(rec, dast).join(" ")).toContain(`"${dast.env}"`);
  });
});
