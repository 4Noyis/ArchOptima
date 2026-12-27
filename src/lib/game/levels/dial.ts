import type { ComponentKind } from "../components";
import type { Dial } from "./types";

/** Ayarın durabildiği parçalar: biri tahtadaysa ayar açıktır. */
export const dialParts = ({ on }: Pick<Dial, "on">): readonly ComponentKind[] => (typeof on === "string" ? [on] : on);
