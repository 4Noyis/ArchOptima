import { describe, expect, it } from "vitest";
import { checkIntegrity, loadCatalog } from "@/lib/catalog/load";
import { resourceLogo } from "@/lib/resourceLogos";

const catalog = loadCatalog();
/** Kataloğun, ilk tasarımı değiştirilmiş bir kopyasını denetler. */
const problemsWith = (change: (d: (typeof catalog.sdDesigns)[number]) => void) => {
  const broken = structuredClone(catalog);
  change(broken.sdDesigns[0]);
  return checkIntegrity(broken);
};

describe("katalog", () => {
  it("şemaya ve referans bütünlüğüne uyar", () => {
    expect(checkIntegrity(catalog)).toEqual([]);
    expect(Object.keys(catalog.resources).length).toBeGreaterThanOrEqual(150);
    expect(Object.keys(catalog.sdTools).length).toBeGreaterThanOrEqual(40);
    expect(catalog.sdDesigns.length).toBeGreaterThanOrEqual(15);
  });

  it("tasarımdaki bozuk kaynak, araç ve bağlantı bildirilir", () => {
    const id = catalog.sdDesigns[0].id;
    expect(problemsWith((d) => void (d.refs[0].resource = "olmayan-kaynak"))).toEqual([`sistem tasarımı ${id}: bilinmeyen kaynak "olmayan-kaynak"`]);
    expect(problemsWith((d) => d.nodes[1].tools.push("olmayan-arac"))).toEqual([`sistem tasarımı ${id}: bilinmeyen araç "olmayan-arac" (${catalog.sdDesigns[0].nodes[1].id})`]);
    expect(problemsWith((d) => void (d.edges[0].to = "olmayan-dugum"))).toHaveLength(1);
  });

  it("yayıncı logosu alan adından bulunur, bilinmeyen adreste logo uydurulmaz", () => {
    const logo = (id: string) => resourceLogo(catalog.resources[id])?.title;
    expect([logo("kaniko-readme"), logo("argocd-docs"), logo("amazon-dynamo-2007")]).toEqual(["Kaniko", "Argo", "Amazon Web Services"]);
    expect(resourceLogo({ id: "x", url: "https://example.org/" })).toBeUndefined();
  });
});
