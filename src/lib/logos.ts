/**
 * Araç ve platform logoları.
 *
 * Kaynak: Simple Icons (CC0-1.0, https://simpleicons.org). Logolar markaların
 * tescilli işaretleridir ve yalnızca aracı tanımlamak için kullanılır.
 * Simple Icons'ta bulunmayan markalar (AWS, Microsoft, CrowdStrike…) için logo
 * taklit edilmez; marka renginde bir monogram rozeti gösterilir.
 */
import {
  siAnsible,
  siArgo,
  siDocker,
  siFalco,
  siFlux,
  siGithub,
  siGitlab,
  siGo,
  siGooglecloud,
  siHelm,
  siJenkins,
  siKaniko,
  siKubernetes,
  siOctopusdeploy,
  siOpentelemetry,
  siOpentext,
  siOwasp,
  siPython,
  siRedhat,
  siSonarqubeserver,
  siTekton,
  siTerraform,
  siTrivy,
  type SimpleIcon,
} from "simple-icons";

export type Logo =
  | { kind: "icon"; title: string; hex: string; path: string }
  | { kind: "mono"; title: string; hex: string; text: string };

const icon = (i: SimpleIcon, hex?: string): Logo => ({ kind: "icon", title: i.title, hex: hex ?? `#${i.hex}`, path: i.path });
const mono = (text: string, hex: string, title: string): Logo => ({ kind: "mono", text, hex, title });

/** Kütüphanedeki yayıncıların logoları (src/lib/resourceLogos.ts kimlikle seçer). */
export const techLogos: Record<string, Logo> = {
  go: icon(siGo),
  python: icon(siPython),
  github: icon(siGithub),
  gitlab: icon(siGitlab),
  jenkins: icon(siJenkins),
  tekton: icon(siTekton),
  sonarqube: icon(siSonarqubeserver),
  fortify: icon(siOpentext),
  "owasp-dependency-check": icon(siOwasp),
  trivy: icon(siTrivy),
  crowdstrike: mono("CS", "#e01e26", "CrowdStrike"),
  cosign: mono("sig", "#4f46a5", "Sigstore"),
  falco: icon(siFalco),
  docker: icon(siDocker),
  kaniko: icon(siKaniko, "#c98200"),
  argocd: icon(siArgo),
  flux: icon(siFlux),
  "argo-rollouts": icon(siArgo),
  helm: icon(siHelm),
  octopus: icon(siOctopusdeploy),
  "web-deploy": mono("MS", "#5e5e5e", "Microsoft"),
  terraform: icon(siTerraform),
  ansible: icon(siAnsible),
  opentelemetry: icon(siOpentelemetry),
  aws: mono("aws", "#d97a00", "Amazon Web Services"),
  gcp: icon(siGooglecloud),
  "onprem-rhel": icon(siRedhat),
  kubernetes: icon(siKubernetes),
};

export const logoFor = (id: string): Logo | undefined => techLogos[id];

/** Beyaz kartonda okunmayacak kadar açık marka renklerini koyulaştırır. */
export function readableHex(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.72 ? "#12302f" : hex;
}
