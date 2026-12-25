/** Bölüm kaydı. Dosya listesi sabittir: bir bölümü oyuna almak için yalnız kendi dosyası doldurulur. */
import { level as adClicks } from "./ad-clicks";
import { level as autocomplete } from "./autocomplete";
import { level as chat } from "./chat";
import { level as fileSync } from "./file-sync";
import { level as flashSale } from "./flash-sale";
import { level as globalLaunch } from "./global-launch";
import { level as leaderboard } from "./leaderboard";
import { level as ledger } from "./ledger";
import { level as messageArchive } from "./message-archive";
import { level as monolithSplit } from "./monolith-split";
import { level as nearby } from "./nearby";
import { level as newsFeed } from "./news-feed";
import { level as notification } from "./notification";
import { level as officePortal } from "./office-portal";
import { level as orderEvents } from "./order-events";
import { level as pastebin } from "./pastebin";
import { level as photoMeta } from "./photo-meta";
import { level as publicApi } from "./public-api";
import { level as releaseDay } from "./release-day";
import { level as supplyChain } from "./supply-chain";
import { level as telemetry } from "./telemetry";
import { level as ticketing } from "./ticketing";
import { level as urlShortener } from "./url-shortener";
import { level as video } from "./video";
import { level as weatherApi } from "./weather-api";
import { level as webCrawler } from "./web-crawler";
import type { LevelDef } from "./types";

/** Oyundaki sıra (docs/arena). */
export const LEVEL_ORDER = ["tutorial", "blog", "weather-api", "pastebin", "office-portal", "url-shortener", "public-api", "notification", "photo-meta", "news-feed", "ticketing", "chat", "nearby", "telemetry", "leaderboard", "autocomplete", "video", "file-sync", "web-crawler", "flash-sale", "release-day", "supply-chain", "ledger", "order-events", "ad-clicks", "message-archive", "monolith-split", "global-launch"] as const;

const all: readonly (LevelDef | null)[] = [weatherApi, pastebin, officePortal, urlShortener, publicApi, notification, photoMeta, newsFeed, ticketing, chat, nearby, telemetry, leaderboard, autocomplete, video, fileSync, webCrawler, flashSale, releaseDay, supplyChain, ledger, orderEvents, adClicks, messageArchive, monolithSplit, globalLaunch];
/** Dönüştürülmüş bölümler. */
export const LEVELS: Readonly<Record<string, LevelDef>> = Object.fromEntries(all.flatMap((l) => (l ? [[l.id, l]] : [])));
