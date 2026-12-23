import { mAll, tTr, type T } from "../i18n/core";
import type { ProfileInput } from "./schema";

/**
 * Şirket örneği: kamuya açık mühendislik yazılarından çıkarılmış YAKLAŞIK profil.
 * `facts` yazıda açıkça geçenler, `assumptions` formu doldurmak için yapılan varsayımlar.
 * Şirketin onayladığı ya da bugünkü mimarisi değildir.
 */
export type CompanySource = { name: string; year: number; refs: string[]; facts: string[]; assumptions: string[] };

export type ExampleProfile = { id: string; title: string; description: string; profile: ProfileInput; company?: CompanySource };

export const examples: ExampleProfile[] = mAll<ExampleProfile[]>([
  {
    id: "dotnet-jenkins-argocd",
    title: ".NET · Jenkins · SonarQube · Fortify · CrowdStrike · Argo CD",
    description:
      "On-prem Windows sunuculardaki .NET uygulamasını AWS üzerinde Kubernetes'e taşıyan, regüle sektörde çalışan şirket.",
    profile: {
      name: "Örnek Finans A.Ş. – Ödeme API",
      technologies: ["dotnet", "github", "jenkins", "sonarqube", "fortify", "crowdstrike", "argocd"],
      current: { hosting: ["onprem-windows"] },
      target: { hosting: ["aws"], runtime: "kubernetes" },
      environments: ["dev", "test", "uat", "prod"],
      constraints: {
        compliance: ["bddk", "iso27001"],
        teamSize: "medium",
        availability: "high",
        budget: "medium",
        releaseFrequency: "weekly",
      },
    },
  },
  {
    id: "legacy-windows",
    title: ".NET Framework · TeamCity · Octopus · Windows Server",
    description: "IIS üzerinde çalışan eski .NET Framework uygulaması; şimdilik on-prem kalacak.",
    profile: {
      name: "Kurum İçi Portal",
      technologies: ["dotnet-framework", "azure-repos", "teamcity", "sonarqube", "octopus"],
      current: { hosting: ["onprem-windows"] },
      target: { hosting: ["onprem-windows"], runtime: "windows-iis" },
      environments: ["dev", "test", "prod"],
      constraints: { compliance: [], teamSize: "small", availability: "standard", budget: "low", releaseFrequency: "monthly" },
    },
  },
  {
    id: "startup-go-gha",
    title: "Go · GitHub Actions · AWS (karar verilmemiş)",
    description: "Küçük ekip, hızlı sürüm, düşük bütçe.",
    profile: {
      name: "SaaS MVP",
      technologies: ["go", "nodejs", "github", "github-actions", "snyk", "datadog"],
      current: { hosting: [] },
      target: { hosting: ["aws"], runtime: "undecided" },
      environments: ["dev", "prod"],
      constraints: { compliance: [], teamSize: "small", availability: "standard", budget: "low", releaseFrequency: "daily" },
    },
  },
  {
    id: "rhel-java",
    title: "Java · GitLab CI · RHEL on-prem · OpenShift",
    description: "Kamu kurumu; RHEL altyapısı, OpenShift'e geçiş planı.",
    profile: {
      name: "e-Hizmet Platformu",
      technologies: ["java", "gitlab", "gitlab-ci", "sonarqube", "checkmarx", "nexus", "ansible"],
      current: { hosting: ["onprem-rhel"] },
      target: { hosting: ["onprem-rhel"], runtime: "openshift" },
      environments: ["dev", "test", "preprod", "prod"],
      constraints: { compliance: ["iso27001", "kvkk"], teamSize: "large", availability: "mission-critical", budget: "high", releaseFrequency: "weekly" },
    },
  },

  /* ------------------------------------------------------------------ */
  /* Şirket örnekleri (kamuya açık yazılara göre yaklaşık)               */
  /* ------------------------------------------------------------------ */
  {
    id: "company-stackoverflow-2016",
    title: ".NET Framework · GitLab · TeamCity · IIS on-prem (Stack Overflow, 2016)",
    description: "Kendi veri merkezlerinde Windows/IIS üzerinde çalışan ASP.NET MVC uygulaması; TeamCity ile derleme, PowerShell ile sıralı dağıtım.",
    company: {
      name: "Stack Overflow",
      year: 2016,
      refs: ["stackoverflow-architecture-2016", "stackoverflow-deployment-2016"],
      facts: [
        "Web katmanı: IIS 8.5, ASP.NET MVC, .NET 4.6.1, Windows Server 2012 R2.",
        "Kod deposu GitLab (şirket içi), derleme TeamCity.",
        "Dağıtım: PowerShell betiği; sunucu HAProxy'den çıkarılır, dosyalar kopyalanır, geri eklenir.",
        "Veritabanı geçişleri koddan önce çalışır.",
        "Geliştirme ortamına günde ~25, prod'a günde 5–10 dağıtım.",
        "Tüm sunucu ve servisler ikinci bir veri merkezinde yedekli.",
        "SQL Server AlwaysOn kümeleri, Redis, arama için Elasticsearch.",
      ],
      assumptions: [
        "Ekip büyüklüğü, bütçe ve uyumluluk gereksinimi yazılarda yok: varsayılan değerler bırakıldı.",
        "Ortamlar yazıdaki geliştirme (CI) ve prod dağıtımlarından türetildi.",
      ],
    },
    profile: {
      name: "Stack Overflow (2016, yaklaşık)",
      technologies: ["dotnet-framework", "gitlab", "teamcity"],
      current: { hosting: ["onprem-windows"] },
      target: { hosting: ["onprem-windows"], runtime: "windows-iis" },
      environments: ["dev", "prod"],
      design: { traits: ["search"], scale: "unknown" },
      constraints: { compliance: [], teamSize: "medium", availability: "high", budget: "medium", releaseFrequency: "daily" },
    },
  },
  {
    id: "company-github-2017",
    title: "Ruby on Rails · Kubernetes · kendi veri merkezi (GitHub, 2017)",
    description: "github.com'u çalıştıran Rails uygulamasının kendi veri merkezlerindeki Kubernetes kümelerine taşınması; ChatOps ile dağıtım.",
    company: {
      name: "GitHub",
      year: 2017,
      refs: ["github-kubernetes-2017"],
      facts: [
        "github.com'u çalıştıran Ruby on Rails uygulaması Kubernetes'e taşındı.",
        "Kümeler kendi veri merkezlerinde, fiziksel sunucularda (\"Kubernetes on Metal\").",
        "Dağıtım sohbet üzerinden (ChatOps); iç CI platformu konteyner imajı üretecek şekilde genişletildi.",
        "Trafik özellik bayrağıyla kademeli geçirildi (önce küçük bir pay, sonra %10, sonra %100).",
        "Kubernetes kümelerine günde onlarca dağıtım.",
      ],
      assumptions: [
        "Sunucu işletim sistemi yazıda yok: Kubernetes düğümleri için Linux varsayıldı.",
        "CI aracının adı yazıda yok; teknoloji olarak eklenmedi.",
        "Ortam olarak yazıdaki inceleme (review lab) kümesi ve prod kullanıldı.",
      ],
    },
    profile: {
      name: "GitHub (2017, yaklaşık)",
      technologies: ["ruby", "github"],
      current: { hosting: ["onprem-linux"] },
      target: { hosting: ["onprem-linux"], runtime: "kubernetes" },
      existing: { cluster: "yes" },
      environments: ["review", "prod"],
      constraints: { compliance: [], teamSize: "large", availability: "standard", budget: "medium", releaseFrequency: "daily" },
    },
  },
  {
    id: "company-shopify-2018",
    title: "Ruby on Rails · Kubernetes · Google Cloud (Shopify, 2018)",
    description: "Rails monolitinin ve servislerin veri merkezinden Google Cloud üzerinde Kubernetes tabanlı bir PaaS'a taşınması; Kafka da Kubernetes'te.",
    company: {
      name: "Shopify",
      year: 2018,
      refs: ["shopify-google-cloud-2018", "shopify-kafka-kubernetes-2018"],
      facts: [
        "Bulut altyapısı Google Cloud ile kuruluyor; üretim servisleri Kubernetes üzerinde bir PaaS'ta toplanıyor.",
        "Ana uygulama bir Rails monoliti.",
        "Günde yüzlerce kez prod'a yeni özellik çıkılıyor.",
        "Kafka, Google Cloud'da Kubernetes üzerinde (StatefulSet) çalıştırılıyor.",
      ],
      assumptions: [
        "Uygulama kodunun deposu yazılarda yok; yalnız Chef yapılandırmasının GitHub'da olduğu yazıyor. GitHub varsayıldı.",
        "Veri merkezindeki sunucuların işletim sistemi yazıda yok: Linux varsayıldı.",
        "Ortamlar, ekip, bütçe ve CI aracı yazılarda yok.",
      ],
    },
    profile: {
      name: "Shopify (2018, yaklaşık)",
      technologies: ["ruby", "github"],
      current: { hosting: ["onprem-linux"] },
      target: { hosting: ["gcp"], runtime: "kubernetes" },
      environments: ["dev", "prod"],
      design: { traits: ["event-stream"], scale: "large" },
      constraints: { compliance: [], teamSize: "large", availability: "high", budget: "medium", releaseFrequency: "on-demand" },
    },
  },
  {
    id: "company-slack-2017",
    title: "PHP/Hack · Go · Redis + Kafka iş kuyruğu · AWS (Slack, 2017)",
    description: "PHP/Hack web uygulamasının arka plan iş kuyruğu: Redis kuyruğunun önüne Kafka ve Go ile yazılmış ara servisler.",
    company: {
      name: "Slack",
      year: 2017,
      refs: ["slack-job-queue-2017"],
      facts: [
        "Web uygulaması PHP/Hack; yeni ara servisler (Kafkagate, JQRelay) Go ile yazıldı.",
        "Arka plan işleri Redis tabanlı kuyrukta; önüne dayanıklı tampon olarak Kafka kondu.",
        "Slack AWS üzerinde; Kafka aracıları EC2 sunucularında.",
        "Geçiş çift yazma ve iş türü iş türü kademeli yapıldı.",
      ],
      assumptions: [
        "Çalışma ortamı olarak EC2 sunucuları (Linux VM) varsayıldı; işletim sistemi yazıda yok.",
        "Kaynak kontrol, CI, ortamlar ve sürüm sıklığı yazıda yok.",
      ],
    },
    profile: {
      name: "Slack iş kuyruğu (2017, yaklaşık)",
      technologies: ["php", "go"],
      current: { hosting: ["aws"] },
      target: { hosting: ["aws"], runtime: "vm-linux" },
      environments: ["dev", "prod"],
      design: { traits: ["async-jobs", "event-stream"], scale: "large" },
      constraints: { compliance: [], teamSize: "large", availability: "high", budget: "medium", releaseFrequency: "daily" },
    },
  },
]);

/** Örneğin etkin dildeki hali: başlık, açıklama, profil adı ve şirket notları çevrilir. */
export function localizeExample(example: ExampleProfile, t: T = tTr): ExampleProfile {
  return {
    ...example,
    title: t(example.title),
    description: t(example.description),
    profile: { ...example.profile, name: example.profile.name && t(example.profile.name) },
    company: example.company && {
      ...example.company,
      facts: example.company.facts.map((x) => t(x)),
      assumptions: example.company.assumptions.map((x) => t(x)),
    },
  };
}
