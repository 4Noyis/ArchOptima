import type { Metadata } from "next";
import { ResourceBrowser } from "@/components/resources/ResourceBrowser";
import { catalog } from "@/lib/catalog/client";

export const metadata: Metadata = { title: "Kaynak kütüphanesi — ArchOptima" };

export default function ResourcesPage() {
  const resources = Object.values(catalog.resources);
  // Her kaynağın kaç desende / aşamada kullanıldığı.
  const usage: Record<string, number> = {};
  const bump = (id: string) => (usage[id] = (usage[id] ?? 0) + 1);
  catalog.patterns.forEach((p) => {
    p.references.forEach((r) => bump(r.resource));
    p.fit.signals.forEach((s) => s.refs.forEach(bump));
  });
  Object.values(catalog.stages).forEach((s) => s.references.forEach((r) => bump(r.resource)));

  return (
    <div className="mx-auto w-full max-w-[1200px] px-5 py-8">
      <h1 className="font-display text-3xl font-semibold tracking-tight">Kaynak kütüphanesi</h1>
      <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted">
        ArchOptima&apos;nın her önerisi bu kaynaklardan en az birine dayanır. Kitapların içeriği kopyalanmaz; künye,
        bölüm referansı ve kendi cümlelerimizle yazılmış özetler tutulur. Kaynaklar repoda{" "}
        <code className="rounded bg-panel-2 px-1 font-mono text-xs">resources/*.yaml</code> altında; katkılar PR ile.
      </p>
      <ResourceBrowser resources={resources} usage={usage} />
    </div>
  );
}
