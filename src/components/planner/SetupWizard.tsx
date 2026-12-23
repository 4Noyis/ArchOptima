"use client";

/**
 * İlk kurulum sihirbazı: soruları sırayla sorar (dil → kaynak kontrol → CI → güvenlik →
 * barındırma → çalışma ortamı → uygulama ihtiyaçları → ortamlar/kısıtlar → özet).
 * Her seçeneğin neden seçilebileceği ve avantajları yazılır; uyumsuz seçenekler
 * uyumluluk kurallarıyla (src/lib/engine/compat.ts) kapatılır ve nedeni gösterilir.
 */
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent, type ReactNode } from "react";
import { ToolLogo } from "@/components/ToolLogo";
import { useCatalog, useT } from "@/i18n/context";
import { mAll } from "@/i18n/core";
import { checkCompat, previewOptions, type CompatIssue } from "@/lib/engine/compat";
import { looseProfile, suggestTechnologies } from "@/lib/engine/suggest";
import { complianceLabels, designScaleLabels, designTraitLabels, hostingLabels, runtimeLabels } from "@/lib/labels";
import {
  complianceOptions,
  designScales,
  designTraits,
  hostingOptions,
  runtimeOptions,
  type Catalog,
  type Hosting,
  type ProfileInput,
  type Runtime,
  type TechCategory,
} from "@/lib/schema";
import { optionUi } from "./Compat";

/* ------------------------------------------------------------------ */
/* İlk ziyaret                                                          */
/* ------------------------------------------------------------------ */

const KEY = "archoptima.setup.v1";
const listeners = new Set<() => void>();
const readDone = () => {
  try {
    return localStorage.getItem(KEY) === "done";
  } catch {
    return true;
  }
};

/** Sihirbaz daha önce tamamlandı / atlandı mı? Sunucuda "tamamlandı" sayılır (hidrasyon farkı olmasın). */
export function useFirstVisit() {
  const done = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    readDone,
    () => true,
  );
  return {
    pending: !done,
    done: () => {
      try {
        localStorage.setItem(KEY, "done");
      } catch {
        /* özel gezinme: yok say */
      }
      listeners.forEach((l) => l());
    },
  };
}

/* ------------------------------------------------------------------ */
/* Seçenek açıklamaları (barındırma / çalışma ortamı)                  */
/* ------------------------------------------------------------------ */

const HOSTING_INFO: Record<Hosting, string[]> = mAll({
  aws: ["En geniş yönetilen servis yelpazesi", "ECS, EKS, Lambda gibi çok sayıda çalışma ortamı"],
  azure: [".NET ve Microsoft ekosistemiyle güçlü entegrasyon", "Entra ID ile kurumsal kimlik"],
  gcp: ["Kubernetes'in (GKE) ve Cloud Run'ın doğduğu platform", "Veri ve analitik servisleri güçlü"],
  "onprem-linux": ["Veri ve donanım tamamen sizde", "Lisans maliyeti düşük, araç desteği geniş"],
  "onprem-rhel": ["Kurumsal destekli Linux; OpenShift'in temeli", "Uzun destek süresi ve sertifikalı ekosistem"],
  "onprem-windows": [".NET Framework ve IIS uygulamaları için doğal ortam", "Active Directory ile entegrasyon"],
});

const RUNTIME_INFO: Record<Runtime, { why: string; pros: string[] }> = mAll({
  kubernetes: { why: "Çok sayıda servis, ekip ve sık dağıtım varsa.", pros: ["Taşınabilir: bulutta ve şirket içinde aynı model", "GitOps, kademeli dağıtım, otomatik ölçekleme"] },
  openshift: { why: "Kurumsal destekli Kubernetes ve RHEL altyapısı isteniyorsa.", pros: ["Güvenlik varsayılanları sıkı", "Yerleşik CI/CD, imaj kayıt ve izleme"] },
  "managed-containers": { why: "Küme işletmeden konteyner çalıştırmak istiyorsanız.", pros: ["Kontrol düzlemi sağlayıcıda", "Küçük ekip için düşük işletme yükü"] },
  "vm-linux": { why: "Mevcut uygulama sunucuda çalışıyor ve konteynerleşme henüz yoksa.", pros: ["Değişiklik en az", "Ansible gibi araçlarla tekrarlanabilir kurulum"] },
  "windows-iis": { why: ".NET Framework / IIS uygulaması Windows'ta kalacaksa.", pros: ["Uygulamaya dokunmadan otomasyon", "Octopus / Web Deploy ile kademeli dağıtım"] },
  serverless: { why: "Olay tetiklemeli, değişken yüklü küçük işlevler için.", pros: ["Sunucu yönetimi yok", "Kullandıkça öde; sıfıra ölçeklenir"] },
  undecided: { why: "Emin değilseniz: motor her seçeneği karşılaştırır.", pros: ["Öneriler alternatifleri yan yana gösterir"] },
});

/* ------------------------------------------------------------------ */
/* Sihirbaz                                                             */
/* ------------------------------------------------------------------ */

const EMPTY: ProfileInput = {
  name: "",
  technologies: [],
  current: { hosting: [] },
  target: { hosting: [], runtime: "undecided", mode: "unknown" },
  existing: { cluster: "unknown" },
  environments: ["dev", "test", "prod"],
  design: { traits: [], scale: "unknown" },
  constraints: { compliance: [], teamSize: "medium", availability: "standard", budget: "medium", releaseFrequency: "weekly" },
};

type StepId = "intro" | "language" | "scm" | "ci" | "quality-security" | "current" | "target" | "runtime" | "needs" | "envs" | "summary";
const STEPS: { id: StepId; title: string; lead: string; optional?: boolean }[] = mAll([
  { id: "intro", title: "Hoş geldiniz", lead: "Birkaç soruyla sisteminizi tanımlayalım; her adımda seçeneklerin ne işe yaradığını ve neden seçilebileceğini göreceksiniz." },
  { id: "language", title: "Hangi dilleri kullanıyorsunuz?", lead: "Derleme, test ve paketleme adımları dile göre belirlenir. Birden fazla seçebilirsiniz." },
  { id: "scm", title: "Kod nerede duruyor?", lead: "Kaynak kontrol sistemi, CI tetiklemesini ve güvenlik kontrollerini belirler." },
  { id: "ci", title: "Derleme hattı (CI) hangi araçla çalışacak?", lead: "Mevcut aracınızı seçin ya da ★ önerilere bakın. Boş bırakırsanız motor önerir.", optional: true },
  { id: "quality-security", title: "Kod kalitesi ve güvenlik araçları", lead: "Kullandıklarınızı seçin. ★ önerilenler dile ve kaynak kontrole göre en iyi uygulamalardır.", optional: true },
  { id: "current", title: "Uygulama şu an nerede çalışıyor?", lead: "Taşıma yoksa ya da yeni bir uygulamaysa boş bırakın.", optional: true },
  { id: "target", title: "Nereye gidecek?", lead: "En az bir hedef seçin. Birden fazla seçerseniz bunların alternatif mi hibrit mi olduğu sorulur." },
  { id: "runtime", title: "Hangi çalışma ortamında koşacak?", lead: "Seçimlerinizle uyumsuz olanlar kapalıdır; nedeni kartın üzerinde yazar." },
  { id: "needs", title: "Uygulamanın ihtiyaçları neler?", lead: "Sistem tasarımı önerileri (kuyruk, önbellek, CDN, bölümleme…) buradan çıkar. Emin olmadıklarınızı boş bırakın.", optional: true },
  { id: "envs", title: "Ortamlar ve kısıtlar", lead: "Kodun prod'a kadar geçtiği ortamlar ve ekibinizin koşulları." },
  { id: "summary", title: "Özet", lead: "Seçimlerinizi kontrol edin. Uyumsuzluk varsa ilgili adıma dönüp düzeltebilirsiniz." },
]);

const TECH_STEP: Partial<Record<StepId, TechCategory>> = { language: "language", scm: "scm", ci: "ci", "quality-security": "quality-security" };

export function SetupWizard({ onClose, onFinish }: { onClose: () => void; onFinish: (p: ProfileInput) => void }) {
  const t = useT();
  const catalog = useCatalog();
  const [i, setI] = useState(0);
  const [draft, setDraft] = useState<ProfileInput>(EMPTY);
  const step = STEPS[i];
  const loose = useMemo(() => looseProfile(draft), [draft]);
  const suggestions = useMemo(() => suggestTechnologies(loose, catalog), [loose, catalog]);
  const issues = useMemo(() => checkCompat(loose, catalog), [loose, catalog]);
  const verdicts = useMemo(
    () =>
      previewOptions(loose, catalog, [
        ...Object.keys(catalog.technologies).map((id) => `tech:${id}`),
        ...hostingOptions.map((h) => `target:${h}`),
        ...runtimeOptions.map((r) => `runtime:${r}`),
      ]),
    [loose, catalog],
  );
  const dialog = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    heading.current?.focus();
  }, [i]);

  const techs = new Set(draft.technologies ?? []);
  const toggleTech = (id: string) =>
    setDraft((d) => {
      const s = new Set(d.technologies ?? []);
      if (s.has(id)) s.delete(id);
      else s.add(id);
      return { ...d, technologies: [...s] };
    });
  const toggleHosting = (key: "current" | "target", h: Hosting) =>
    setDraft((d) => {
      const list = d[key]?.hosting ?? [];
      const next = list.includes(h) ? list.filter((x) => x !== h) : [...list, h];
      return key === "current" ? { ...d, current: { hosting: next } } : { ...d, target: { ...d.target, hosting: next } };
    });

  const missing = (): string | null => {
    if (step.id === "language" && !(draft.technologies ?? []).some((id) => catalog.technologies[id]?.category === "language")) return t("En az bir dil seçin.");
    if (step.id === "scm" && !(draft.technologies ?? []).some((id) => catalog.technologies[id]?.category === "scm")) return t("Bir kaynak kontrol sistemi seçin.");
    if (step.id === "target" && !draft.target.hosting.length) return t("En az bir hedef seçin.");
    if (step.id === "envs" && !(draft.environments ?? []).length) return t("Bir ortam dizisi seçin.");
    return null;
  };
  const blocker = missing();
  const errors = issues.filter((x) => x.severity === "error");

  // Basit odak tuzağı + Esc.
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape") {
      e.preventDefault();
      onClose();
      return;
    }
    if (e.key !== "Tab" || !dialog.current) return;
    const f = [...dialog.current.querySelectorAll<HTMLElement>("button:not([disabled]),input,select,[tabindex='0'],a[href]")];
    if (!f.length) return;
    const first = f[0];
    const last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  const cat = TECH_STEP[step.id];

  return (
    <div className="fixed inset-0 z-[60] grid place-items-center bg-[#2e2823]/40 p-2 backdrop-blur-sm sm:p-6">
      <div
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby="ao-wiz-title"
        onKeyDown={onKey}
        className="flex max-h-[calc(100dvh-1rem)] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-line bg-panel shadow-paper sm:max-h-[calc(100dvh-3rem)]"
      >
        <header className="border-b border-line px-5 pb-3 pt-4">
          <div className="flex items-center gap-3">
            <span className="text-xs font-medium text-muted">
              {t("Adım {i} / {n}", { i: i + 1, n: STEPS.length })}
            </span>
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-panel-2" aria-hidden>
              <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${((i + 1) / STEPS.length) * 100}%` }} />
            </div>
            <button type="button" onClick={onClose} className="rounded px-2 py-1 text-sm text-muted hover:bg-panel-2 hover:text-text">
              {t("Atla")}
            </button>
          </div>
          <h2 id="ao-wiz-title" ref={heading} tabIndex={-1} className="mt-3 font-display text-xl font-semibold outline-none sm:text-2xl">
            {t(step.title)}
          </h2>
          <p className="mt-1 text-sm leading-relaxed text-muted">{t(step.lead)}</p>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {step.id === "intro" && (
            <div className="space-y-4">
              <label className="block">
                <span className="mb-1.5 block text-sm font-medium">{t("Uygulama / sistem adı")}</span>
                <input
                  value={draft.name ?? ""}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                  placeholder={t("ör. Ödeme API")}
                  className="w-full rounded-lg bg-ink px-3 py-2.5 text-base ring-1 ring-line focus:outline-none focus:ring-accent"
                />
              </label>
              <ul className="grid gap-2 text-sm sm:grid-cols-3">
                {[
                  [t("Teslimat hattı"), t("Derlemeden prod'a kadar aşamalar, araçlar ve ortamlar.")],
                  [t("Sistem tasarımı"), t("Kuyruk, önbellek, CDN gibi backend yapı taşları.")],
                  [t("Uyumluluk"), t("Birlikte çalışmayan seçimler kapanır, nedeni kaynakla yazılır.")],
                ].map(([title, d]) => (
                  <li key={title} className="rounded-lg bg-panel-2 p-3 ring-1 ring-line">
                    <b className="block">{title}</b>
                    <span className="text-muted">{d}</span>
                  </li>
                ))}
              </ul>
              <p className="text-sm text-muted">{t("İstediğiniz zaman “Atla” deyip hazır bir örnekle başlayabilir, sihirbazı Profil bölümünden yeniden açabilirsiniz.")}</p>
            </div>
          )}

          {cat && (
            <Cards>
              {Object.values(catalog.technologies)
                .filter((tech) => tech.category === cat)
                .sort((a, b) => Number(suggestions.byTech.has(b.id)) - Number(suggestions.byTech.has(a.id)))
                .map((tech) => {
                  const ui = optionUi(verdicts.get(`tech:${tech.id}`), techs.has(tech.id), t);
                  const star = ui.blocked ? undefined : suggestions.byTech.get(tech.id);
                  return (
                    <Card
                      key={tech.id}
                      multi
                      selected={techs.has(tech.id)}
                      onToggle={() => toggleTech(tech.id)}
                      blocked={ui.blocked}
                      icon={<ToolLogo id={tech.id} size={20} />}
                      title={tech.name}
                      star={star?.reasons[0]?.text}
                      issues={ui.flag ? ui.issues : []}
                      flag={ui.flag}
                      pros={tech.benefits.slice(0, 2)}
                    />
                  );
                })}
            </Cards>
          )}

          {(step.id === "current" || step.id === "target") && (
            <Cards>
              {hostingOptions.map((h) => {
                const key = step.id === "target" ? "target" : "current";
                const on = (draft[key]?.hosting ?? []).includes(h);
                const ui = key === "target" ? optionUi(verdicts.get(`target:${h}`), on, t) : optionUi(undefined, on, t);
                return (
                  <Card
                    key={h}
                    multi
                    selected={on}
                    onToggle={() => toggleHosting(key, h)}
                    blocked={ui.blocked}
                    issues={ui.flag ? ui.issues : []}
                    flag={ui.flag}
                    icon={<ToolLogo id={h} size={20} />}
                    title={t(hostingLabels[h])}
                    pros={HOSTING_INFO[h].map((p) => t(p))}
                  />
                );
              })}
            </Cards>
          )}
          {step.id === "target" && draft.target.hosting.length > 1 && (
            <Choice
              label={t("Birden fazla hedef ne anlama geliyor?")}
              value={draft.target.mode ?? "unknown"}
              options={[
                ["alternatives", t("Alternatifler (biri seçilecek)")],
                ["hybrid", t("Birlikte (hibrit)")],
                ["unknown", t("Bilmiyorum")],
              ]}
              onChange={(mode) => setDraft({ ...draft, target: { ...draft.target, mode: mode as "unknown" } })}
            />
          )}

          {step.id === "runtime" && (
            <>
              <Cards radio label={t("Hedef çalışma ortamı")}>
                {runtimeOptions.map((r) => {
                  const on = (draft.target.runtime ?? "undecided") === r;
                  const ui = optionUi(verdicts.get(`runtime:${r}`), on, t);
                  return (
                    <Card
                      key={r}
                      selected={on}
                      onToggle={() => setDraft({ ...draft, target: { ...draft.target, runtime: r } })}
                      blocked={ui.blocked}
                      issues={ui.flag ? ui.issues : []}
                      flag={ui.flag}
                      title={t(runtimeLabels[r])}
                      why={t(RUNTIME_INFO[r].why)}
                      pros={RUNTIME_INFO[r].pros.map((p) => t(p))}
                    />
                  );
                })}
              </Cards>
              <Choice
                label={t("Kullanabileceğiniz bir Kubernetes/OpenShift kümesi var mı?")}
                value={draft.existing?.cluster ?? "unknown"}
                options={[
                  ["yes", t("Var")],
                  ["no", t("Yok")],
                  ["unknown", t("Bilmiyorum")],
                ]}
                onChange={(c) => setDraft({ ...draft, existing: { cluster: c as "unknown" } })}
              />
            </>
          )}

          {step.id === "needs" && (
            <>
              <Cards>
                {designTraits.map((trait) => {
                  const on = (draft.design?.traits ?? []).includes(trait);
                  return (
                    <Card
                      key={trait}
                      multi
                      selected={on}
                      onToggle={() =>
                        setDraft((d) => {
                          const cur = d.design?.traits ?? [];
                          const next = cur.includes(trait) ? cur.filter((x) => x !== trait) : [...cur, trait];
                          return { ...d, design: { scale: d.design?.scale ?? "unknown", traits: next } };
                        })
                      }
                      title={t(designTraitLabels[trait].label)}
                      why={t(designTraitLabels[trait].hint)}
                    />
                  );
                })}
              </Cards>
              <Choice
                label={t("Beklenen ölçek")}
                value={draft.design?.scale ?? "unknown"}
                options={designScales.map((s) => [s, t(designScaleLabels[s])])}
                onChange={(v) => setDraft({ ...draft, design: { traits: draft.design?.traits ?? [], scale: v as "unknown" } })}
              />
            </>
          )}

          {step.id === "envs" && (
            <div className="space-y-1">
              <Choice
                label={t("Ortamlar (terfi sırası)")}
                value={(draft.environments ?? []).join(",")}
                options={[
                  ["dev,prod", "dev → prod"],
                  ["dev,test,prod", "dev → test → prod"],
                  ["dev,test,uat,prod", "dev → test → uat → prod"],
                  ["dev,qa,staging,prod", "dev → qa → staging → prod"],
                ]}
                onChange={(v) => setDraft({ ...draft, environments: v.split(",") })}
                hint={t("Test/staging ortamı, güvenlik taraması (DAST) gibi aşamaların koştuğu yerdir. Daha fazlasını Profil'den ekleyebilirsiniz.")}
              />
              <Choice
                label={t("Ekip büyüklüğü")}
                value={draft.constraints.teamSize ?? "medium"}
                options={[["small", t("Küçük (≤8)")], ["medium", t("Orta")], ["large", t("Büyük (çok ekip)")]]}
                onChange={(v) => setDraft({ ...draft, constraints: { ...draft.constraints, teamSize: v as "small" } })}
              />
              <Choice
                label={t("Erişilebilirlik")}
                value={draft.constraints.availability ?? "standard"}
                options={[["standard", t("Standart")], ["high", t("Yüksek")], ["mission-critical", t("Kritik")]]}
                onChange={(v) => setDraft({ ...draft, constraints: { ...draft.constraints, availability: v as "standard" } })}
              />
              <Choice
                label={t("Sürüm sıklığı")}
                value={draft.constraints.releaseFrequency ?? "weekly"}
                options={[["monthly", t("Aylık")], ["weekly", t("Haftalık")], ["daily", t("Günlük")], ["on-demand", t("İsteğe bağlı")]]}
                onChange={(v) => setDraft({ ...draft, constraints: { ...draft.constraints, releaseFrequency: v as "weekly" } })}
              />
              <fieldset className="pt-3">
                <legend className="mb-2 text-sm font-medium">{t("Uyumluluk gereksinimleri (varsa)")}</legend>
                <div className="flex flex-wrap gap-2">
                  {complianceOptions.map((c) => {
                    const on = (draft.constraints.compliance ?? []).includes(c);
                    return (
                      <button
                        key={c}
                        type="button"
                        aria-pressed={on}
                        onClick={() =>
                          setDraft((d) => {
                            const cur = d.constraints.compliance ?? [];
                            return { ...d, constraints: { ...d.constraints, compliance: cur.includes(c) ? cur.filter((x) => x !== c) : [...cur, c] } };
                          })
                        }
                        className={`rounded-full px-3 py-1.5 text-sm ring-1 ${on ? "bg-accent text-white ring-accent" : "bg-panel ring-line hover:bg-panel-2"}`}
                      >
                        {t(complianceLabels[c])}
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            </div>
          )}

          {step.id === "summary" && <Summary draft={draft} issues={issues} jump={(id) => setI(STEPS.findIndex((s) => s.id === id))} />}
        </div>

        <footer className="flex flex-wrap items-center gap-2 border-t border-line px-5 py-3">
          {blocker && <span className="text-sm text-gate">{blocker}</span>}
          {!blocker && step.id !== "summary" && errors.length > 0 && <span className="text-sm text-[#8f2c20]">✕ {t("{n} uyumsuz seçim", { n: errors.length })}</span>}
          <div className="ml-auto flex gap-2">
            {i > 0 && (
              <button type="button" onClick={() => setI(i - 1)} className="rounded-lg px-3.5 py-2 text-sm ring-1 ring-line hover:bg-panel-2">
                {t("← Geri")}
              </button>
            )}
            {step.id !== "summary" ? (
              <button
                type="button"
                disabled={!!blocker}
                onClick={() => setI(i + 1)}
                className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-deep disabled:cursor-not-allowed disabled:opacity-50"
              >
                {step.optional && isEmptyStep(step.id, draft, catalog) ? t("Bu adımı atla →") : t("İleri →")}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onFinish(draft)}
                className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-deep"
              >
                {errors.length ? t("Uyumsuzluklarla birlikte uygula") : t("Önerileri göster")}
              </button>
            )}
          </div>
        </footer>
      </div>
    </div>
  );
}

function isEmptyStep(id: StepId, d: ProfileInput, catalog: Catalog) {
  const cat = TECH_STEP[id];
  if (cat) return !(d.technologies ?? []).some((tech) => catalog.technologies[tech]?.category === cat);
  if (id === "current") return !(d.current?.hosting ?? []).length;
  if (id === "needs") return !(d.design?.traits ?? []).length;
  return false;
}

function Cards({ children, radio, label }: { children: ReactNode; radio?: boolean; label?: string }) {
  return (
    <div role={radio ? "radiogroup" : "group"} aria-label={label} className="grid gap-2 sm:grid-cols-2">
      {children}
    </div>
  );
}

/** Seçenek kartı: ad, neden, avantajlar, ★ öneri gerekçesi ve uyumluluk durumu. */
function Card({
  title,
  icon,
  why,
  pros = [],
  star,
  selected,
  onToggle,
  multi,
  blocked,
  flag,
  issues = [],
}: {
  title: string;
  icon?: ReactNode;
  why?: string;
  pros?: string[];
  star?: string;
  selected: boolean;
  onToggle: () => void;
  multi?: boolean;
  blocked?: boolean;
  flag?: "error" | "warning";
  issues?: CompatIssue[];
}) {
  const t = useT();
  const err = flag === "error";
  return (
    <button
      type="button"
      role={multi ? undefined : "radio"}
      aria-checked={multi ? undefined : selected}
      aria-pressed={multi ? selected : undefined}
      aria-disabled={blocked || undefined}
      onClick={() => !blocked && onToggle()}
      className={`flex h-full flex-col gap-1.5 rounded-xl p-3 text-left text-sm ring-1 transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
        blocked
          ? "cursor-not-allowed bg-panel-2/50 ring-line"
          : selected
            ? err
              ? "bg-[#b23a2a]/6 ring-2 ring-[#b23a2a]/60"
              : "bg-accent/8 ring-2 ring-accent"
            : "bg-panel ring-line hover:bg-panel-2/70"
      }`}
    >
      <span className="flex items-center gap-2">
        <span
          aria-hidden
          className={`grid h-5 w-5 shrink-0 place-items-center ${multi ? "rounded" : "rounded-full"} text-[11px] ring-1 ${
            selected ? "bg-accent text-white ring-accent" : "ring-line"
          } ${blocked ? "border border-dashed border-muted/60 ring-0" : ""}`}
        >
          {selected ? "✓" : ""}
        </span>
        {icon}
        <span className={`font-semibold ${blocked ? "text-muted line-through decoration-muted/50" : ""}`}>{title}</span>
        {star && (
          <span className="ml-auto rounded bg-gate/15 px-1.5 text-[11px] font-semibold text-gate" title={t("Önerilen")}>
            {t("★ önerilen")}
          </span>
        )}
      </span>
      {why && <span className="text-[13px] text-text/85">{why}</span>}
      {pros.length > 0 && (
        <span className="text-[13px] leading-snug text-muted">
          {pros.map((p) => (
            <span key={p} className="block">
              + {p}
            </span>
          ))}
        </span>
      )}
      {star && <span className="text-[12.5px] leading-snug text-gate">{t("★ Neden: {reason}", { reason: star })}</span>}
      {issues.map((x) => (
        <span key={x.id} className={`text-[12.5px] leading-snug ${x.severity === "error" ? "text-[#8f2c20]" : "text-gate"}`}>
          {x.severity === "error" ? (blocked ? t("✕ Seçilemez:") : t("✕ Uyumsuz:")) : t("⚠ Doğrulayın:")}{" "}
          <b>{x.title}.</b> {x.why}
        </span>
      ))}
    </button>
  );
}

function Choice({
  label,
  value,
  options,
  onChange,
  hint,
}: {
  label: string;
  value: string;
  options: (readonly [string, string])[] | [string, string][];
  onChange: (v: string) => void;
  hint?: string;
}) {
  return (
    <fieldset className="pt-4">
      <legend className="mb-2 text-sm font-medium">{label}</legend>
      {hint && <p className="-mt-1 mb-2 text-[13px] text-muted">{hint}</p>}
      <div role="radiogroup" className="flex flex-wrap gap-2">
        {options.map(([v, l]) => (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={value === v}
            onClick={() => onChange(v)}
            className={`rounded-full px-3 py-1.5 text-sm ring-1 ${value === v ? "bg-accent text-white ring-accent" : "bg-panel ring-line hover:bg-panel-2"}`}
          >
            {l}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

function Summary({ draft, issues, jump }: { draft: ProfileInput; issues: CompatIssue[]; jump: (id: StepId) => void }) {
  const t = useT();
  const catalog = useCatalog();
  const names = (cat: TechCategory) =>
    (draft.technologies ?? [])
      .filter((id) => catalog.technologies[id]?.category === cat)
      .map((id) => catalog.technologies[id].name)
      .join(", ") || "—";
  const rows: [string, string, StepId][] = [
    [t("Diller"), names("language"), "language"],
    [t("Kaynak kontrol"), names("scm"), "scm"],
    ["CI", names("ci"), "ci"],
    [t("Kalite / güvenlik"), names("quality-security"), "quality-security"],
    [t("Şu an"), (draft.current?.hosting ?? []).map((h) => t(hostingLabels[h])).join(", ") || t("yeni / taşıma yok"), "current"],
    [t("Hedef"), draft.target.hosting.map((h) => t(hostingLabels[h])).join(", ") || "—", "target"],
    [t("Çalışma ortamı"), t(runtimeLabels[draft.target.runtime ?? "undecided"]), "runtime"],
    [t("İhtiyaçlar"), (draft.design?.traits ?? []).map((trait) => t(designTraitLabels[trait].label)).join(", ") || "—", "needs"],
    [t("Ortamlar"), (draft.environments ?? []).join(" → "), "envs"],
  ];
  return (
    <div className="space-y-4">
      <dl className="divide-y divide-line rounded-xl text-sm ring-1 ring-line">
        {rows.map(([k, v, id]) => (
          <div key={k} className="flex items-baseline gap-3 px-3 py-2">
            <dt className="w-32 shrink-0 text-muted">{k}</dt>
            <dd className="min-w-0 flex-1">{v}</dd>
            <button type="button" onClick={() => jump(id)} className="shrink-0 text-xs text-accent-deep hover:underline">
              {t("Düzenle")}
            </button>
          </div>
        ))}
      </dl>
      {issues.length > 0 ? (
        <ul className="space-y-2 text-sm">
          {issues.map((x) => (
            <li key={x.id} className={`rounded-lg p-2.5 ring-1 ${x.severity === "error" ? "bg-[#b23a2a]/6 ring-[#b23a2a]/30" : "bg-gate/8 ring-gate/30"}`}>
              <b className={x.severity === "error" ? "text-[#8f2c20]" : "text-gate"}>
                {x.severity === "error" ? "✕ " : "⚠ "}
                {x.title}
              </b>
              <p className="text-text/85">{x.why}</p>
              {x.fix && (
                <p className="text-muted">
                  {t("Ne yapılabilir:")} {x.fix}
                </p>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-lg bg-env/10 p-2.5 text-sm text-env ring-1 ring-env/30">✓ {t("Seçimler arasında bilinen bir uyumsuzluk yok.")}</p>
      )}
    </div>
  );
}
