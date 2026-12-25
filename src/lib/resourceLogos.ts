/**
 * Kütüphanedeki kaynağın görseli: yayıncısının logosu, linkin alan adından bulunur.
 * Kapak veya sayfa görselleri telifli olduğu için kopyalanmaz; logolar Simple Icons (CC0) paketindendir.
 */
import {
  siBackstage,
  siCloudflare,
  siCncf,
  siDiscord,
  siDropbox,
  siGoogle,
  siInfluxdb,
  siK3s,
  siMdnwebdocs,
  siMeta,
  siNetflix,
  siOreilly,
  siShopify,
  siSpdx,
  siStackoverflow,
  siStripe,
  siUber,
  type SimpleIcon,
} from "simple-icons";
import { logoFor, type Logo } from "./logos";
import type { Resource } from "./schema";
import { sdLogos } from "./sd/logos";

const icon = (i: SimpleIcon): Logo => ({ kind: "icon", title: i.title, hex: `#${i.hex}`, path: i.path });

/** Alan adı yayıncıyı göstermeyen kaynaklar. */
const BY_ID: Record<string, Logo | undefined> = {
  "kaniko-readme": logoFor("kaniko"),
  "facebook-memcache-2013": icon(siMeta),
  "amazon-dynamo-2007": logoFor("aws"),
  "software-engineering-at-google": icon(siGoogle),
  "wsgi-what-is": logoFor("python"),
};

/** Alan adı → logo; alt alan adları da eşleşir, en özel olan önce yazılır. */
const BY_HOST: [string, Logo | undefined][] = [
  ["kubernetes.io", logoFor("kubernetes")],
  ["learn.microsoft.com", logoFor("web-deploy")],
  ["docs.aws.amazon.com", logoFor("aws")],
  ["aws.dev", logoFor("aws")],
  ["cloud.google.com", logoFor("gcp")],
  ["sre.google", icon(siGoogle)],
  ["developer.mozilla.org", icon(siMdnwebdocs)],
  ["docs.github.com", logoFor("github")],
  ["github.com", logoFor("github")],
  ["github.blog", logoFor("github")],
  ["redhat.com", logoFor("onprem-rhel")],
  ["shopify.engineering", icon(siShopify)],
  ["owasp.org", logoFor("owasp-dependency-check")],
  ["owaspsamm.org", logoFor("owasp-dependency-check")],
  ["netflixtechblog.com", icon(siNetflix)],
  ["netflix.com", icon(siNetflix)],
  ["nickcraver.com", icon(siStackoverflow)],
  ["discord.com", icon(siDiscord)],
  ["uber.com", icon(siUber)],
  ["stripe.com", icon(siStripe)],
  ["dropbox.tech", icon(siDropbox)],
  ["go.dev", logoFor("go")],
  ["influxdata.com", icon(siInfluxdb)],
  ["oreilly.com", icon(siOreilly)],
  ["k3s.io", icon(siK3s)],
  ["cncf.io", icon(siCncf)],
  ["argo-cd.readthedocs.io", logoFor("argocd")],
  ["argoproj.github.io", logoFor("argo-rollouts")],
  ["fluxcd.io", logoFor("flux")],
  ["helm.sh", logoFor("helm")],
  ["jenkins.io", logoFor("jenkins")],
  ["octopus.com", logoFor("octopus")],
  ["ansible.com", logoFor("ansible")],
  ["hashicorp.com", logoFor("terraform")],
  ["docker.com", logoFor("docker")],
  ["backstage.io", icon(siBackstage)],
  ["opentelemetry.io", logoFor("opentelemetry")],
  ["gitlab.com", logoFor("gitlab")],
  ["falco.org", logoFor("falco")],
  ["tekton.dev", logoFor("tekton")],
  ["spdx.dev", icon(siSpdx)],
  ["sigstore.dev", logoFor("cosign")],
  ["kafka.apache.org", sdLogos.kafka],
  ["rabbitmq.com", sdLogos.rabbitmq],
  ["elastic.co", sdLogos.elasticsearch],
  ["cloudflare.com", icon(siCloudflare)],
  ["haproxy.org", sdLogos.haproxy],
  ["sonarsource.com", logoFor("sonarqube")],
  ["microfocus.com", logoFor("fortify")],
  ["crowdstrike.com", logoFor("crowdstrike")],
  ["trivy.dev", logoFor("trivy")],
];

export function resourceLogo(r: Pick<Resource, "id" | "url">): Logo | undefined {
  if (BY_ID[r.id]) return BY_ID[r.id];
  const host = new URL(r.url).hostname;
  return BY_HOST.find(([h]) => host === h || host.endsWith(`.${h}`))?.[1];
}
