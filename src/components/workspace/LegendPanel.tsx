import { useT } from "@/i18n/context";
import { m } from "@/i18n/core";
import { edgeKindColor } from "@/lib/theme";
import { kindStyle } from "../diagram/parts";
import { StatusBadge } from "./SelectionDetail";

const FLOWS = [
  ["flow", m("Hat içi akış (çıktı → sonraki aşama)")],
  ["commit", m("Git commit (ortam deposuna sürüm)")],
  ["sync", m("Dağıtım / senkronizasyon")],
  ["promote", m("Ortam terfisi")],
  ["monitor", m("Telemetri")],
] as const;

/** Haritanın dili: bölge türleri, bağlantılar, araç durumları ve kısayollar. */
export function LegendPanel() {
  const t = useT();
  return (
    <div className="space-y-5 text-sm">
      <section>
        <h3 className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-muted">{t("Bölgeler (aşamalar)")}</h3>
        <ul className="grid grid-cols-2 gap-1.5 text-xs">
          {Object.entries(kindStyle).map(([k, v]) => (
            <li key={k} className="flex items-center gap-1.5">
              <span className="grid h-5 w-5 place-items-center rounded font-mono text-[10px] font-bold" style={{ color: v.color, background: `${v.color}1c` }}>
                {v.icon}
              </span>
              {t(v.title)}
            </li>
          ))}
        </ul>
        <p className="mt-1.5 text-xs text-muted">
          <Bold text={t("3D sahnede her aşama bir **istasyon** (depolar silo, ortamlar hangar, kapılar portal çerçeveli); araçlar istasyonun üstündeki **makinelerdir**. “Sade” ayrıntı ray, panel ve şerit süslerini kaldırır; anlam aynı kalır.")} />
        </p>
      </section>
      <section>
        <h3 className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-muted">{t("Bağlantılar (veri / iş akışı)")}</h3>
        <ul className="space-y-1 text-xs">
          {FLOWS.map(([k, l]) => (
            <li key={k} className="flex items-center gap-2">
              <span className="h-[3px] w-6 rounded" style={{ background: edgeKindColor[k] }} />
              {t(l)}
            </li>
          ))}
        </ul>
        <p className="mt-1.5 text-xs text-muted">
          <Bold text={t("3D sahnede hat içi akış, commit ve terfi **konveyördür**; üstündeki oklar yönü gösterir. Dağıtım senkronizasyonu ve telemetri yük taşımaz: kesik **sinyal hattı** olarak çizilir.")} />
        </p>
      </section>
      <section>
        <h3 className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-muted">{t("Araç durumları — karıştırılmaz")}</h3>
        <ul className="space-y-1.5 text-xs">
          <li className="flex gap-2">
            <StatusBadge status="declared" />
            <span>{t("Formda seçtiğiniz araç. Düz kenarlı. Kurulu olduğu doğrulanmadı.")}</span>
          </li>
          <li className="flex gap-2">
            <StatusBadge status="recommended" />
            <span>{t("Formda bu aşama için araç yok; katalog varsayılanı. Kesik kenarlı.")}</span>
          </li>
          <li className="flex gap-2">
            <span className="rounded px-1 text-[9px] font-semibold uppercase text-muted ring-1 ring-line">{t("doğrulanmış")}</span>
            <span>{t("ArchOptima doğrulanmış kanıt üretmez; bu durum hiçbir öğede gösterilmez.")}</span>
          </li>
          <li className="flex gap-2">
            <span className="px-1 font-bold text-accent-deep">?</span>
            <span>{t("Araç aşamayı yan yeteneğiyle dolduruyor; yapılandırıldığı varsayıldı.")}</span>
          </li>
        </ul>
      </section>
      <section>
        <h3 className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-muted">{t("Klavye")}</h3>
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
          <dt className="font-mono">↑ ↓</dt>
          <dd>{t("Şeritte bölümler arasında gez (Enter: aç)")}</dd>
          <dt className="font-mono">Tab</dt>
          <dd>{t("Harita kartları ve araçları; 3D istasyon etiketleri ve seçili istasyonun makineleri")}</dd>
          <dt className="font-mono">← → ↑ ↓</dt>
          <dd>{t("3D istasyon etiketleri arasında hat sırasıyla gez (Home/End: baş/son); kamera odaklanan istasyona döner")}</dd>
          <dt className="font-mono">Esc</dt>
          <dd>{t("Seçimi kaldır · göz hizasından çık")}</dd>
          <dt className="font-mono">W A S D</dt>
          <dd>{t("Göz hizasında yürü (Q/E veya ←/→ dön, Shift hızlı)")}</dd>
        </dl>
      </section>
    </div>
  );
}

/** Çeviri metnindeki **vurgulu** parçaları kalın gösterir; cümle tek anahtar olarak çevrilir. */
function Bold({ text }: { text: string }) {
  return text.split("**").map((part, i) =>
    i % 2 ? (
      <b key={i} className="text-text">
        {part}
      </b>
    ) : (
      part
    ),
  );
}
