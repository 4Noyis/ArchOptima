import type { Metadata } from "next";
import Game from "@/components/game/Game";
import { getI18n } from "@/i18n/server";

export const metadata: Metadata = { title: getI18n("tr").t("Mimari arenası — ArchOptima") };

export default function Page() {
  return <Game />;
}
