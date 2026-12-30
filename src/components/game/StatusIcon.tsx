import { mat } from "@/lib/theme";
import { STATUS } from "./colors";
import { TONE_COLOR, type StatusTone } from "./shared";

/** `close`: kıl payı. Tahmin kazanıyor, ama yük biraz fazla gelirse kaybedecek. */
export type Tone = StatusTone | "close";
export const COLOR: Record<Tone, string> = { ...TONE_COLOR, close: STATUS.close };

/** Durum işareti: renk tek başına kalmasın diye her durumun biçimi de farklı. ✓ daire, ! üçgen, ± baklava, × sekizgen, – içi boş daire. */
export function StatusIcon({ tone, size = 14, className }: { tone: Tone; size?: number; className?: string }) {
  const c = COLOR[tone];
  return (
    <svg className={className} viewBox="0 0 16 16" width={size} height={size} style={{ flex: "none" }} fill="none" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden focusable="false">
      {tone === "ok" && (
        <>
          <circle cx={8} cy={8} r={7.5} fill={c} />
          <path d="M4.8 8.3l2.2 2.2 4.2-4.6" stroke={mat.foam} />
        </>
      )}
      {tone === "warn" && (
        <>
          <path d="M8 1.6L15 14H1z" fill={c} stroke={c} strokeWidth={1.6} />
          <path d="M8 6v3.6M8 12v.1" stroke={mat.ink} />
        </>
      )}
      {tone === "close" && (
        <>
          <path d="M8 .9L15.1 8 8 15.1.9 8z" fill={c} stroke={c} strokeWidth={1.4} />
          <path d="M8 4.2v4.6M5.7 6.5h4.6M5.7 11h4.6" stroke={mat.foam} strokeWidth={1.7} />
        </>
      )}
      {tone === "bad" && (
        <>
          <path d="M5 .6h6L15.4 5v6L11 15.4H5L.6 11V5z" fill={c} />
          <path d="M5.4 5.4l5.2 5.2M10.6 5.4l-5.2 5.2" stroke={mat.foam} />
        </>
      )}
      {tone === "off" && (
        <>
          <circle cx={8} cy={8} r={6.6} stroke={c} strokeWidth={1.6} />
          <path d="M5.4 8h5.2" stroke={c} />
        </>
      )}
    </svg>
  );
}
