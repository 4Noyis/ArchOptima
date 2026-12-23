import { ResourcesPage, resourcesMetadata } from "@/views/ResourcesPage";

export const metadata = resourcesMetadata("en");

export default function Page() {
  return <ResourcesPage lang="en" />;
}
