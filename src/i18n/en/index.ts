import type { Dict } from "../core";
import levels from "./levels";
import arenaEngine from "./arena-engine.json";
import arenaTools from "./arena-tools.json";
import arenaUi from "./arena-ui.json";
import engine from "./engine.json";
import game from "./game.json";
import live from "./live.json";
import narrator from "./narrator.json";
import planner from "./planner.json";
import sd from "./sd.json";
import site from "./site.json";
import story from "./story.json";
import tutorial from "./tutorial.json";
import workspace from "./workspace.json";

/** Türkçe metin → İngilizce. Katalog içeriğinin çevirisi: catalog/i18n/en/. */
export const en: Dict = { ...levels, ...arenaEngine, ...arenaTools, ...arenaUi, ...engine, ...game, ...live, ...narrator, ...planner, ...sd, ...site, ...story, ...tutorial, ...workspace };
