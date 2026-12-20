import { logoFor, readableHex, type Logo } from "@/lib/logos";

/** Araç/platform logosu; Simple Icons'ta yoksa marka renginde monogram. */
export function ToolLogo({ id, logo, size = 14, className = "" }: { id?: string; logo?: Logo; size?: number; className?: string }) {
  const l = logo ?? (id ? logoFor(id) : undefined);
  if (!l) return null;
  const color = readableHex(l.hex);
  if (l.kind === "icon") {
    return (
      <svg role="img" aria-label={l.title} viewBox="0 0 24 24" width={size} height={size} className={`shrink-0 ${className}`} fill={color}>
        <title>{l.title}</title>
        <path d={l.path} />
      </svg>
    );
  }
  return (
    <span
      role="img"
      aria-label={l.title}
      title={l.title}
      className={`inline-grid shrink-0 place-items-center rounded-[3px] font-semibold leading-none text-white ${className}`}
      style={{ width: size, height: size, background: color, fontSize: Math.max(6, size * (l.text.length > 2 ? 0.38 : 0.5)) }}
    >
      {l.text}
    </span>
  );
}
