/**
 * Her bölümün kaynakları: `resources/*.yaml` kimlikleri, tasarım dosyasındaki sırayla.
 * Asıl liste docs/arena/levels/*.md içindeki "Sources" tablosudur; tests/arena/sources.test.ts ikisini karşılaştırır.
 */
import type { T } from "@/i18n/core";
import type { Catalog } from "@/lib/schema";

type Listed = {
  /** Bölümü yazarken okuduklarımız. */
  read: readonly string[];
  /** Yalnız özetini okuduklarımız. */
  abstract?: readonly string[];
  /** Okumadıklarımız: ileri okuma. */
  further: readonly string[];
};

export const SOURCES: Readonly<Record<string, Listed>> = {
  tutorial: { read: ["primer-scaling-aws", "twelve-factor"], further: ["system-design-interview-v1"] },
  blog: { read: ["azure-pattern-cache-aside", "system-design-primer"], abstract: ["facebook-memcache-2013"], further: ["system-design-interview-v1"] },
  "weather-api": { read: ["system-design-primer", "azure-pattern-cache-aside", "fielding-rest", "primer-scaling-aws"], further: ["cloudflare-what-is-cdn"] },
  pastebin: { read: ["primer-pastebin", "primer-scaling-aws"], further: [] },
  "office-portal": { read: ["haproxy-docs", "twelve-factor", "stackoverflow-architecture-2016", "ansible-docs"], further: ["c4-deployment-diagram"] },
  "url-shortener": { read: ["primer-pastebin", "system-design-primer"], further: ["bytebytego-sdi-course"] },
  "public-api": { read: ["stripe-rate-limiters-2017", "azure-pattern-rate-limiting"], further: ["bytebytego-sdi-course"] },
  notification: { read: ["azure-pattern-competing-consumers", "azure-pattern-queue-load-leveling", "rabbitmq-tutorials", "uber-push-platform-2020"], further: ["bytebytego-sdi-course"] },
  "photo-meta": { read: ["azure-pattern-valet-key", "primer-scaling-aws"], further: ["cloudflare-what-is-cdn", "system-design-interview-v1"] },
  "news-feed": { read: ["primer-twitter", "linkedin-feed-2026"], further: ["bytebytego-sdi-course"] },
  ticketing: { read: ["azure-pattern-queue-load-leveling"], further: ["bytebytego-sdi-course", "designing-data-intensive-applications"] },
  chat: { read: ["slack-realtime-messaging-2023", "discord-billions-messages-2017", "uber-push-platform-2020", "mdn-websockets"], further: ["bytebytego-sdi-course"] },
  nearby: { read: ["uber-h3-2018", "kafka-intro"], further: ["bytebytego-sdi-course"] },
  telemetry: { read: ["influxdb-v2-docs", "kafka-intro"], further: ["influxdb-line-protocol", "bytebytego-sdi-course"] },
  leaderboard: { read: ["system-design-primer", "azure-pattern-sharding", "kafka-intro"], further: ["bytebytego-sdi-course"] },
  autocomplete: { read: ["azure-pattern-cache-aside", "primer-twitter", "kafka-intro"], further: ["bytebytego-sdi-course"] },
  video: { read: ["netflix-open-connect", "azure-pattern-valet-key", "azure-pattern-competing-consumers"], further: ["cloudflare-what-is-cdn", "system-design-interview-v1"] },
  "file-sync": { read: ["dropbox-magic-pocket-2016"], further: ["system-design-interview-v1", "bytebytego-sdi-course"] },
  "web-crawler": { read: ["primer-web-crawler"], further: ["bytebytego-sdi-course", "elasticsearch-intro"] },
  "flash-sale": { read: ["shopify-pods-2018", "azure-pattern-queue-load-leveling", "kubernetes-docs"], further: ["bytebytego-sdi-course"] },
  "release-day": { read: ["google-sre-workbook", "fowler-canary", "fowler-blue-green", "fowler-feature-toggles", "k8s-probes", "argo-rollouts-docs", "github-kubernetes-2017"], further: ["netflix-kayenta"] },
  "supply-chain": { read: ["owasp-cicd-top10", "slsa", "sigstore", "owasp-devsecops-guideline"], further: ["trivy-docs", "nist-ssdf"] },
  ledger: { read: ["azure-pattern-circuit-breaker", "azure-pattern-queue-load-leveling", "azure-pattern-competing-consumers"], further: ["release-it-2e", "bytebytego-sdi-course"] },
  "order-events": { read: ["azure-pattern-publisher-subscriber", "kafka-intro", "slack-job-queue-2017"], further: ["designing-data-intensive-applications", "software-architecture-hard-parts"] },
  "ad-clicks": { read: ["kafka-intro", "influxdb-v2-docs", "azure-pattern-sharding"], further: ["designing-data-intensive-applications", "bytebytego-sdi-course"] },
  "message-archive": { read: ["amazon-dynamo-2007", "discord-billions-messages-2017", "discord-trillions-messages-2023"], further: ["bytebytego-sdi-course"] },
  "monolith-split": { read: ["azure-strangler-fig", "fowler-strangler-fig"], further: ["monolith-to-microservices", "building-microservices-2e"] },
  "global-launch": { read: ["primer-scaling-aws", "slack-realtime-messaging-2023", "stackoverflow-architecture-2016", "netflix-open-connect"], further: ["aws-well-architected", "bytebytego-sdi-course"] },
};

/** Ekranda yazan kaynak: `by` yayıncı (yoksa ilk yazar) ve yıl. */
export type SourceLink = { title: string; by: string; url: string };
export type LevelSources = { read: SourceLink[]; further: SourceLink[] };

/** Sunucuda çağrılır: tarayıcıya kaynak kataloğu değil, bölümlerin yalnız kendi kaynakları gider. */
export function linkSources(resources: Catalog["resources"], t: T): Record<string, LevelSources> {
  const link = (id: string, note?: string): SourceLink => {
    const { title, url, publisher, authors, year } = resources[id];
    return { title, url, by: [publisher ?? authors?.[0], year, note].filter(Boolean).join(" · ") };
  };
  return Object.fromEntries(
    Object.entries(SOURCES).map(([id, { read, abstract = [], further }]) => [
      id,
      { read: read.map((r) => link(r)), further: [...abstract.map((r) => link(r, t("yalnız özetini okuduk"))), ...further.map((r) => link(r))] },
    ]),
  );
}
