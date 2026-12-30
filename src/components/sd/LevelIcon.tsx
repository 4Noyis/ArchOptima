/** Denetim düzeyleri biçimiyle de ayrılır: sekizgen, üçgen, daire ve onay. Yalnız karton üstünde kullanılır. */
export function LevelIcon({ level, size = 18 }: { level: "error" | "warn" | "info" | "ok"; size?: number }) {
  return (
    <svg aria-hidden viewBox="0 0 18 18" width={size} height={size} className="shrink-0" fill="none" strokeWidth="1.8">
      {level === "error" && (
        <>
          <path d="M5.7 1h6.6L17 5.7v6.6L12.3 17H5.7L1 12.3V5.7z" fill="var(--color-bad)" />
          <path d="M6 6l6 6M12 6l-6 6" stroke="var(--color-foam)" />
        </>
      )}
      {level === "warn" && (
        <>
          <path d="M9 1.8L17 16H1z" fill="var(--color-warn-line)" />
          <path d="M9 6.5v4.7M9 12.6v1.8" stroke="var(--color-ink)" />
        </>
      )}
      {level === "info" && (
        <>
          <circle cx="9" cy="9" r="8" fill="var(--color-petrol)" />
          <path d="M9 8v5.2M9 4.6v1.9" stroke="var(--color-foam)" />
        </>
      )}
      {level === "ok" && (
        <>
          <circle cx="9" cy="9" r="8" fill="var(--color-ok)" />
          <path d="M5 9.2l2.8 2.8L13 6.6" stroke="var(--color-foam)" />
        </>
      )}
    </svg>
  );
}
