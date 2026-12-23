import type { Dict } from "../core";
import engine from "./engine.json";
import game from "./game.json";
import live from "./live.json";
import narrator from "./narrator.json";
import planner from "./planner.json";
import sd from "./sd.json";
import story from "./story.json";
import tutorial from "./tutorial.json";
import workspace from "./workspace.json";

/** Türkçe metin → İngilizce. Katalog içeriğinin çevirisi: catalog/i18n/en/. */
export const en: Dict = { ...engine, ...game, ...live, ...narrator, ...planner, ...sd, ...story, ...tutorial, ...workspace };
