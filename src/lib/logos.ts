/**
 * Araç ve platform logoları.
 *
 * Kaynak: Simple Icons (CC0-1.0, https://simpleicons.org). Logolar markaların
 * tescilli işaretleridir ve yalnızca aracı tanımlamak için kullanılır.
 * Simple Icons'ta bulunmayan markalar (AWS, Azure, CrowdStrike…) için logo
 * taklit edilmez; marka renginde bir monogram rozeti gösterilir.
 */
import {
  siAnsible,
  siArgo,
  siBitbucket,
  siCheckmarx,
  siDatadog,
  siDocker,
  siDotnet,
  siDynatrace,
  siElastic,
  siFalco,
  siFlux,
  siGithub,
  siGithubactions,
  siGitlab,
  siGo,
  siGooglecloud,
  siHarbor,
  siHelm,
  siJenkins,
  siJfrog,
  siKaniko,
  siKubernetes,
  siLinux,
  siNodedotjs,
  siNuget,
  siOctopusdeploy,
  siOpenjdk,
  siOpentelemetry,
  siOpentext,
  siOwasp,
  siPaloaltonetworks,
  siPrometheus,
  siPulumi,
  siPython,
  siRedhat,
  siRedhatopenshift,
  siRust,
  siRuby,
  siPhp,
  siSnyk,
  siSonarqubeserver,
  siSonatype,
  siSpinnaker,
  siTeamcity,
  siTekton,
  siTerraform,
  siTrivy,
  siZap,
  type SimpleIcon,
} from "simple-icons";
import { m } from "../i18n/core";

export type Logo =
  | { kind: "icon"; title: string; hex: string; path: string }
  | { kind: "mono"; title: string; hex: string; text: string };

const icon = (i: SimpleIcon, hex?: string): Logo => ({ kind: "icon", title: i.title, hex: hex ?? `#${i.hex}`, path: i.path });
const mono = (text: string, hex: string, title: string): Logo => ({ kind: "mono", text, hex, title });

const AWS = mono("aws", "#d97a00", "Amazon Web Services");
const AZURE = mono("Az", "#0078d4", "Microsoft Azure");
const MS = mono("MS", "#5e5e5e", "Microsoft");

export const techLogos: Record<string, Logo> = {
  // diller
  dotnet: icon(siDotnet),
  "dotnet-framework": icon(siDotnet),
  java: icon(siOpenjdk),
  go: icon(siGo),
  rust: icon(siRust),
  ruby: icon(siRuby),
  php: icon(siPhp),
  nodejs: icon(siNodedotjs),
  python: icon(siPython),
  // kaynak kontrol
  github: icon(siGithub),
  gitlab: icon(siGitlab),
  bitbucket: icon(siBitbucket),
  "azure-repos": AZURE,
  // CI
  jenkins: icon(siJenkins),
  "github-actions": icon(siGithubactions),
  "gitlab-ci": icon(siGitlab),
  "azure-pipelines": AZURE,
  tekton: icon(siTekton),
  teamcity: icon(siTeamcity),
  // kalite & güvenlik
  sonarqube: icon(siSonarqubeserver),
  fortify: icon(siOpentext),
  checkmarx: icon(siCheckmarx),
  semgrep: mono("Sg", "#1b2a41", "Semgrep"),
  snyk: icon(siSnyk),
  "owasp-dependency-check": icon(siOwasp),
  mend: mono("Me", "#3f51b5", "Mend"),
  gitleaks: mono("GL", "#9a3412", "Gitleaks"),
  trivy: icon(siTrivy),
  crowdstrike: mono("CS", "#e01e26", "CrowdStrike"),
  "prisma-cloud": icon(siPaloaltonetworks),
  "owasp-zap": icon(siZap),
  cosign: mono("sig", "#4f46a5", "Sigstore"),
  syft: mono("Sy", "#0e7c86", "Syft"),
  falco: icon(siFalco),
  // derleme & paket
  docker: icon(siDocker),
  buildah: icon(siRedhat),
  kaniko: icon(siKaniko, "#c98200"),
  "nuget-zip": icon(siNuget),
  rpm: icon(siRedhat),
  // registry
  artifactory: icon(siJfrog),
  nexus: icon(siSonatype),
  harbor: icon(siHarbor),
  ecr: AWS,
  acr: AZURE,
  gar: icon(siGooglecloud),
  ghcr: icon(siGithub),
  // CD
  argocd: icon(siArgo),
  flux: icon(siFlux),
  "openshift-gitops": icon(siRedhatopenshift),
  "argo-rollouts": icon(siArgo),
  flagger: icon(siFlux),
  kustomize: icon(siKubernetes),
  helm: icon(siHelm),
  octopus: icon(siOctopusdeploy),
  spinnaker: icon(siSpinnaker),
  "aws-codedeploy": AWS,
  "ecs-deploy": AWS,
  "aws-sam": AWS,
  "container-apps-deploy": AZURE,
  "cloud-run-deploy": icon(siGooglecloud),
  "web-deploy": MS,
  // IaC
  terraform: icon(siTerraform),
  ansible: icon(siAnsible),
  cloudformation: AWS,
  bicep: AZURE,
  pulumi: icon(siPulumi),
  // gözlemlenebilirlik
  "prometheus-grafana": icon(siPrometheus),
  datadog: icon(siDatadog),
  dynatrace: icon(siDynatrace),
  elastic: icon(siElastic),
  opentelemetry: icon(siOpentelemetry),
  // taşıma
  "aws-mgn": AWS,
  "azure-migrate": AZURE,
  velero: mono("Ve", "#3a6ea5", "Velero"),
};

export const hostingLogos: Record<string, Logo> = {
  aws: AWS,
  azure: AZURE,
  gcp: icon(siGooglecloud),
  "onprem-linux": icon(siLinux, "#3b3229"),
  "onprem-rhel": icon(siRedhat),
  "onprem-windows": mono("Win", "#0067b8", "Windows Server"),
};

export const runtimeLogos: Record<string, Logo> = {
  kubernetes: icon(siKubernetes),
  openshift: icon(siRedhatopenshift),
  "managed-containers": icon(siDocker),
  "vm-linux": icon(siLinux, "#3b3229"),
  "windows-iis": mono("IIS", "#0067b8", "Windows / IIS"),
  serverless: mono("λ", "#c0623f", m("Sunucusuz")),
};

export const logoFor = (id: string): Logo | undefined => techLogos[id] ?? hostingLogos[id] ?? runtimeLogos[id];

/** Kâğıt zeminde okunmayacak kadar açık marka renklerini koyulaştırır. */
export function readableHex(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.72 ? "#3b3229" : hex;
}
