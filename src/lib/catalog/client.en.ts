import data from "@/generated/catalog.en.json";
import type { Catalog } from "../schema";

/** Kataloğun İngilizcesi: `npm run catalog:build`, catalog/i18n/en/ sözlüklerini uygulayarak üretir. */
export const catalog = data as unknown as Catalog;
