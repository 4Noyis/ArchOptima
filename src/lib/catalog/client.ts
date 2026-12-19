import data from "@/generated/catalog.json";
import type { Catalog } from "../schema";

/**
 * `npm run catalog:build` ile üretilen, doğrulanmış katalog.
 * (predev / prebuild / typecheck betikleri bunu otomatik çalıştırır.)
 */
export const catalog = data as unknown as Catalog;
