import { TrProvider } from "@/i18n/provider-tr";
import { RootShell, rootMetadata } from "@/views/RootShell";

export const metadata = rootMetadata("tr");

export default function Layout({ children }: { children: React.ReactNode }) {
  return <RootShell lang="tr" Provider={TrProvider}>{children}</RootShell>;
}
