import { EnProvider } from "@/i18n/provider-en";
import { RootShell, rootMetadata } from "@/views/RootShell";

export const metadata = rootMetadata("en");

export default function Layout({ children }: { children: React.ReactNode }) {
  return <RootShell lang="en" Provider={EnProvider}>{children}</RootShell>;
}
