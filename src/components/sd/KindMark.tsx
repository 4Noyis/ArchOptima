import type { SdKind } from "@/lib/schema";
import { kindMeta } from "@/lib/sd/model";

/** Bileşen türlerinin işaretleri: 16'lık ızgarada, bıçakla kesilmiş gibi düz uçlu çizgiler. */
export const kindPaths: Record<SdKind, string> = {
  client: "M3 3.5h10v7H3zM1.5 13.5h13",
  dns: "M8 2a6 6 0 1 0 0 12A6 6 0 0 0 8 2zM2 8h12M8 2c-3.4 3.4-3.4 8.6 0 12M8 2c3.4 3.4 3.4 8.6 0 12",
  cdn: "M6 6h4v4H6zM1.5 1.5h3v3h-3zM11.5 1.5h3v3h-3zM1.5 11.5h3v3h-3zM11.5 11.5h3v3h-3zM4.5 4.5L6 6M11.5 4.5L10 6M4.5 11.5L6 10M11.5 11.5L10 10",
  lb: "M1.5 8H6M14.5 3H6v10h8.5M6 8h8.5",
  gateway: "M2.5 14V2.5h11V14M6 14V7.5h4V14M1 14h14",
  web: "M2 3h12v10.5H2zM2 6.5h12",
  service: "M8 1.8l5.5 3.1v6.2L8 14.2l-5.5-3.1V4.9zM2.5 4.9L8 8l5.5-3.1M8 8v6.2",
  worker: "M8 5a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM8 1.5V5M8 11v3.5M1.5 8H5M11 8h3.5M3.4 3.4l2.5 2.5M10.1 10.1l2.5 2.5M12.6 3.4l-2.5 2.5M5.9 10.1l-2.5 2.5",
  cache: "M9.5 1.5L3.5 9H8l-1.5 5.5 6-7.5H8z",
  sql: "M3 4c0-1.3 2.2-2.2 5-2.2S13 2.7 13 4 10.8 6.2 8 6.2 3 5.3 3 4zM3 4v8c0 1.3 2.2 2.2 5 2.2s5-.9 5-2.2V4M3 8c0 1.3 2.2 2.2 5 2.2s5-.9 5-2.2",
  nosql: "M6.5 2H4.2v4.5L2 8l2.2 1.5V14h2.3M9.5 2h2.3v4.5L14 8l-2.2 1.5V14H9.5",
  object: "M2 5.5L4 2h8l2 3.5V14H2zM2 5.5h12M6 9h4",
  queue: "M1.5 4.5h3v7h-3zM6.5 4.5h3v7h-3zM11.5 4.5h3v7h-3z",
  stream: "M1.5 5.5c2.2-2.2 4.3-2.2 6.5 0s4.3 2.2 6.5 0M1.5 10.5c2.2-2.2 4.3-2.2 6.5 0s4.3 2.2 6.5 0",
  search: "M7 2.2a4.8 4.8 0 1 0 0 9.6 4.8 4.8 0 0 0 0-9.6zM10.5 10.5l4 4",
  coord: "M6.2 1.8h3.6v3.6H6.2zM1.8 10.6h3.6v3.6H1.8zM10.6 10.6h3.6v3.6h-3.6zM6.5 5.4l-2 5.2M9.5 5.4l2 5.2M5.4 12.4h5.2",
  monitor: "M1 9h3.5l2-5.5 3 9L11.5 9H15",
  ops: "M2 3h12v10.5H2zM4.5 6.2l2 2-2 2M8.5 10.5h3",
  external: "M4.6 12.8a3 3 0 0 1-.4-5.9 4 4 0 0 1 7.7.9 2.6 2.6 0 0 1-.4 5z",
};

/** Türün işareti, ailesinin renginde kesilmiş küçük kartonun üstünde. Adı hep yanında yazdığı için okuyucuya kapalıdır. */
export function KindMark({ kind, size = 20 }: { kind: SdKind; size?: number }) {
  return (
    <svg aria-hidden viewBox="0 0 22 22" width={size} height={size} className="shrink-0">
      <rect width="22" height="22" rx="2" fill={kindMeta[kind].color} />
      <path d={kindPaths[kind]} transform="translate(3 3)" fill="none" stroke="var(--color-foam)" strokeWidth="1.5" />
    </svg>
  );
}
