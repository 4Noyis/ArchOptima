/**
 * Sıcak, kâğıt benzeri nötrler + terracotta/kil vurgu.
 * CSS tarafındaki karşılıkları src/app/globals.css → @theme içinde.
 */
export const palette = {
  paper: "#f5efe4",
  card: "#fbf8f2",
  sand: "#efe7da",
  dune: "#e6dccb",
  line: "#ddd1bf",
  ink: "#2e2823",
  muted: "#7c6f62",
  clay: "#c0623f",
  clayDeep: "#9c4a2d",
  clayLight: "#e3a487",
  ochre: "#b9832b",
  sage: "#5f7f52",
  lilac: "#7f6a9a",
  rose: "#a0566b",
  slate: "#4f7a8a",
  umber: "#8a7d70",
} as const;

export const kindColor = {
  source: palette.umber,
  ci: palette.clay,
  stage: "#b5714f",
  registry: palette.slate,
  repo: palette.ochre,
  cd: palette.lilac,
  gate: palette.ochre,
  env: palette.sage,
  operate: palette.rose,
} as const;

export const edgeKindColor = {
  flow: palette.clay,
  commit: palette.ochre,
  sync: palette.lilac,
  promote: palette.sage,
  monitor: palette.rose,
} as const;

export const laneColor = {
  ci: palette.clay,
  supply: palette.slate,
  deploy: palette.sage,
  operate: palette.rose,
} as const;

/** Kesim matı (docs/tema.md). CSS karşılıkları: globals.css → @theme. */
export const mat = {
  mat: "#1d5a5e",
  deep: "#154649",
  line: "#3f7d80",
  text: "#f3f8f7",
  textMuted: "#cfe1de",
  foam: "#fdfdfb",
  foam2: "#edf2f0",
  foamEdge: "#aeb9b7",
  ink: "#12302f",
  inkMuted: "#4c6462",
  petrol: "#17666b",
  cutter: "#f4c430",
  cutterEdge: "#b98f12",
} as const;
