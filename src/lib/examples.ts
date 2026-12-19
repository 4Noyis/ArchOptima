import type { ProfileInput } from "./schema";

export type ExampleProfile = { id: string; title: string; description: string; profile: ProfileInput };

export const examples: ExampleProfile[] = [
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
];
