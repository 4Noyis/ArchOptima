import type { Metadata } from "next";
import LiveGame from "@/components/game/live/LiveGame";
import { getI18n } from "@/i18n/server";

export const metadata: Metadata = { title: getI18n("tr").t("Canlı akış denemesi — ArchOptima"), robots: { index: false } };

export default function Page() {
  return <LiveGame />;
}
