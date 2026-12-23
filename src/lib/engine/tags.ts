import type { Catalog, Profile } from "../schema";

const CLOUD = new Set(["aws", "azure", "gcp"]);
const LINUX_ONPREM = new Set(["onprem-linux", "onprem-rhel"]);

/**
 * Profili desen kurallarının çalıştığı düz bir etiket kümesine çevirir.
 *
 *   tech:<id>            seçilen her teknoloji
 *   <teknoloji etiketi>  ör. lang:dotnet, gitops, enterprise-sast
 *   has:<slot>           kullanıcının o yuvayı asıl görevi olarak dolduran bir aracı var
 *   can:<slot>           seçili bir araç o yuvayı yan yetenek olarak doldurabilir (doğrulanmalı)
 *   cluster:<yes|no|unknown>  mevcut küme bilgisi; "unknown" hiçbir zaman "no" sayılmaz
 *   target:<hosting>     target:cloud / target:onprem de eklenir
 *   current:<hosting>    current:cloud / current:onprem de eklenir
 *   migrating            mevcut ve hedef barındırma farklı
 *   runtime:<x>          hedef çalışma ortamı
 *   trait:<x>            uygulamanın iş yükü özelliği (sistem tasarımı)
 *   scale:<x>            beklenen ölçek (small / medium / large / unknown)
 *   targets:any          en az bir hedef barındırma seçildi (boş seçim "yok" sayılmaz)
 *   target:linux-only    hedeflerin hepsi şirket içi Linux sunucu
 *   target-mode:<m>      birden fazla hedefte: alternatives / hybrid / unknown
 *   compliance:<x>       compliance:any de eklenir
 *   team:<x>, availability:<x>, budget:<x>, release:<x>
 *   envs:many            4 veya daha fazla ortam
 */
export function profileTags(profile: Profile, catalog: Catalog): Set<string> {
  const tags = new Set<string>();

  for (const id of profile.technologies) {
    const t = catalog.technologies[id];
    if (!t) continue;
    tags.add(`tech:${id}`);
    t.tags.forEach((x) => tags.add(x));
    // Yetenek ürün adından kesin çıkarılmaz: yalnızca aracın asıl görevi "has:" sayılır;
    // diğer yuvalar "can:" (araç bunu yapabilir, yapılandırıldığı bilinmiyor) olarak kalır.
    if (t.category !== "language")
      t.slots.forEach((s) => tags.add(s === t.primary || t.slots.length === 1 ? `has:${s}` : `can:${s}`));
  }

  for (const h of profile.target.hosting) {
    tags.add(`target:${h}`);
    tags.add(CLOUD.has(h) ? "target:cloud" : "target:onprem");
  }
  for (const h of profile.current.hosting) {
    tags.add(`current:${h}`);
    tags.add(CLOUD.has(h) ? "current:cloud" : "current:onprem");
  }
  const cur = new Set(profile.current.hosting);
  if (cur.size > 0 && profile.target.hosting.some((h) => !cur.has(h))) {
    tags.add("migrating");
  }

  tags.add(`runtime:${profile.target.runtime}`);
  for (const t of profile.design?.traits ?? []) tags.add(`trait:${t}`);
  tags.add(`scale:${profile.design?.scale ?? "unknown"}`);
  if (profile.target.hosting.length) tags.add("targets:any");
  if (profile.target.hosting.length && profile.target.hosting.every((h) => LINUX_ONPREM.has(h))) tags.add("target:linux-only");
  if (profile.target.hosting.length > 1) {
    tags.add("targets:multiple");
    tags.add(`target-mode:${profile.target.mode}`);
  }
  tags.add(`cluster:${profile.existing.cluster}`);

  const c = profile.constraints;
  c.compliance.forEach((x) => tags.add(`compliance:${x}`));
  if (c.compliance.length) tags.add("compliance:any");
  tags.add(`team:${c.teamSize}`);
  tags.add(`availability:${c.availability}`);
  tags.add(`budget:${c.budget}`);
  tags.add(`release:${c.releaseFrequency}`);
  if (profile.environments.length >= 4) tags.add("envs:many");

  return tags;
}

/** "etiket", "!etiket" ya da hepsi gereken liste. */
export function matches(expr: string | string[], tags: Set<string>): boolean {
  const list = Array.isArray(expr) ? expr : [expr];
  return list.every((e) => (e.startsWith("!") ? !tags.has(e.slice(1)) : tags.has(e)));
}
