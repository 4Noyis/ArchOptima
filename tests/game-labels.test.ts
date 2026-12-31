import { describe, expect, it } from "vitest";
import { placeLabels, SELECTED, type Placed, type Tag } from "@/components/game/labels";

const tag = (x: number, y: number, prio = 0, w: Tag["w"] = { mark: 23, name: 80, full: 104 }): Tag => ({ x, y, h: 18, w, prio });
const overlaps = (tags: Tag[], out: Placed[]) =>
  tags.flatMap((a, i) => tags.slice(0, i).filter((b, j) => Math.abs(a.x + out[i].dx - b.x - out[j].dx) < (a.w[out[i].size] + b.w[out[j].size]) / 2 && Math.abs(a.y + out[i].dy - b.y - out[j].dy) < 18)).length;

describe("3B tahta etiketleri", () => {
  it("yer varken adı ve doluluğu yerinde yazar", () => {
    expect(placeLabels([tag(100, 100), tag(300, 100)])).toEqual([{ size: "full", dx: 0, dy: 0 }, { size: "full", dx: 0, dy: 0 }]);
  });

  it("sıkışık tahtada hiçbir etiket öbürüne binmez", () => {
    // Telefondaki gibi: 45 px arayla 4 × 6 parça
    const tags = Array.from({ length: 24 }, (_, i) => tag(60 + (i % 6) * 45 + (i % 2) * 7, 60 + Math.floor(i / 6) * 30));
    const out = placeLabels(tags);
    expect(overlaps(tags, out)).toBe(0);
    expect(out.some((p) => p.size !== "mark")).toBe(true);
  });

  it("seçili parça adını hep tam yazar, komşu işaretler yana kayar", () => {
    const tags = [0, 0, SELECTED, 0, 0].map((prio, i) => tag(100 + i * 45, 100, prio));
    const out = placeLabels(tags);
    expect(out[2]).toEqual({ size: "full", dx: 0, dy: 0 });
    expect(overlaps(tags, out)).toBe(0);
  });

  it("dar yerde adını önce sorunlu parça yazar", () => {
    const tags = [0, 0, 2].map((prio, i) => tag(100 + i * 53, 100, prio));
    const out = placeLabels(tags);
    expect(out[2].size).not.toBe("mark");
    expect(out[1].size).toBe("mark");
    expect(overlaps(tags, out)).toBe(0);
  });

  it("aynı girdiye hep aynı yeri verir", () => {
    const tags = Array.from({ length: 12 }, (_, i) => tag(50 + (i % 4) * 60, 50 + Math.floor(i / 4) * 24));
    expect(placeLabels(tags)).toEqual(placeLabels(tags));
  });
});
