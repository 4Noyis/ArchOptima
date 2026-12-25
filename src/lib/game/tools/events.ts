/* Bölümlere özel olayların metinleri. İngilizcesi: src/i18n/en/arena-tools.json. Kaynak: docs/arena/catalog.md#events */
import { mAll } from "@/i18n/core";
import type { GameEvent } from "../events";

export type LevelEventId =
  | "aggregatorCrash"
  | "alertStorm"
  | "badBuild"
  | "badFormula"
  | "bigFile"
  | "bigNewsletter"
  | "bigUploads"
  | "brokerDown"
  | "calm"
  | "cardinality"
  | "celebrity"
  | "configDrift"
  | "conflictEdit"
  | "counterOutage"
  | "crawlTrap"
  | "dataDrift"
  | "dbFailover"
  | "dnsSlow"
  | "doubleClick"
  | "driverSwarm"
  | "duplicateEvents"
  | "duplicatePages"
  | "encoderCrash"
  | "evilPR"
  | "facadeCrash"
  | "fetcherCrash"
  | "hotCell"
  | "hotPartition"
  | "lateEvents"
  | "lbCrash"
  | "leakedSecret"
  | "legacyOff"
  | "legacyPatch"
  | "longTail"
  | "lostWebhook"
  | "memoryLeak"
  | "mondayNoise"
  | "netSplit"
  | "nodeDown"
  | "noisyShop"
  | "oceanLag"
  | "offlineDevice"
  | "onSale"
  | "oversell"
  | "paymentRefused"
  | "poison"
  | "providerSlow"
  | "pspOutage"
  | "pspTimeout"
  | "reconnectStorm"
  | "regionDown"
  | "releaseRush"
  | "replay"
  | "retryStorm"
  | "ruleChange"
  | "runawayScript"
  | "schemaChange"
  | "serviceDown"
  | "silentTarget"
  | "slowSite"
  | "slowStart"
  | "splitRoom"
  | "sqlInjection"
  | "storeCrash"
  | "storeSlow"
  | "tamperedArtifact"
  | "tieBreak"
  | "tombstones"
  | "trending"
  | "vulnDependency"
  | "workerCrash";

export const LEVEL_EVENTS: Record<LevelEventId, GameEvent> = mAll<Record<LevelEventId, GameEvent>>({
  aggregatorCrash: { id: "aggregatorCrash", icon: "•", title: "aggregatorCrash", topic: "", effect: "", counter: "" },
  alertStorm: { id: "alertStorm", icon: "•", title: "alertStorm", topic: "", effect: "", counter: "" },
  badBuild: { id: "badBuild", icon: "•", title: "badBuild", topic: "", effect: "", counter: "" },
  badFormula: { id: "badFormula", icon: "•", title: "badFormula", topic: "", effect: "", counter: "" },
  bigFile: { id: "bigFile", icon: "•", title: "bigFile", topic: "", effect: "", counter: "" },
  bigNewsletter: { id: "bigNewsletter", icon: "•", title: "bigNewsletter", topic: "", effect: "", counter: "" },
  bigUploads: { id: "bigUploads", icon: "•", title: "bigUploads", topic: "", effect: "", counter: "" },
  brokerDown: { id: "brokerDown", icon: "•", title: "brokerDown", topic: "", effect: "", counter: "" },
  calm: { id: "calm", icon: "•", title: "calm", topic: "", effect: "", counter: "" },
  cardinality: { id: "cardinality", icon: "•", title: "cardinality", topic: "", effect: "", counter: "" },
  celebrity: { id: "celebrity", icon: "•", title: "celebrity", topic: "", effect: "", counter: "" },
  configDrift: { id: "configDrift", icon: "•", title: "configDrift", topic: "", effect: "", counter: "" },
  conflictEdit: { id: "conflictEdit", icon: "•", title: "conflictEdit", topic: "", effect: "", counter: "" },
  counterOutage: { id: "counterOutage", icon: "•", title: "counterOutage", topic: "", effect: "", counter: "" },
  crawlTrap: { id: "crawlTrap", icon: "•", title: "crawlTrap", topic: "", effect: "", counter: "" },
  dataDrift: { id: "dataDrift", icon: "•", title: "dataDrift", topic: "", effect: "", counter: "" },
  dbFailover: { id: "dbFailover", icon: "•", title: "dbFailover", topic: "", effect: "", counter: "" },
  dnsSlow: { id: "dnsSlow", icon: "•", title: "dnsSlow", topic: "", effect: "", counter: "" },
  doubleClick: { id: "doubleClick", icon: "•", title: "doubleClick", topic: "", effect: "", counter: "" },
  driverSwarm: { id: "driverSwarm", icon: "•", title: "driverSwarm", topic: "", effect: "", counter: "" },
  duplicateEvents: { id: "duplicateEvents", icon: "•", title: "duplicateEvents", topic: "", effect: "", counter: "" },
  duplicatePages: { id: "duplicatePages", icon: "•", title: "duplicatePages", topic: "", effect: "", counter: "" },
  encoderCrash: { id: "encoderCrash", icon: "•", title: "encoderCrash", topic: "", effect: "", counter: "" },
  evilPR: { id: "evilPR", icon: "•", title: "evilPR", topic: "", effect: "", counter: "" },
  facadeCrash: { id: "facadeCrash", icon: "•", title: "facadeCrash", topic: "", effect: "", counter: "" },
  fetcherCrash: { id: "fetcherCrash", icon: "•", title: "fetcherCrash", topic: "", effect: "", counter: "" },
  hotCell: { id: "hotCell", icon: "•", title: "hotCell", topic: "", effect: "", counter: "" },
  hotPartition: { id: "hotPartition", icon: "•", title: "hotPartition", topic: "", effect: "", counter: "" },
  lateEvents: { id: "lateEvents", icon: "•", title: "lateEvents", topic: "", effect: "", counter: "" },
  lbCrash: { id: "lbCrash", icon: "•", title: "lbCrash", topic: "", effect: "", counter: "" },
  leakedSecret: { id: "leakedSecret", icon: "•", title: "leakedSecret", topic: "", effect: "", counter: "" },
  legacyOff: { id: "legacyOff", icon: "•", title: "legacyOff", topic: "", effect: "", counter: "" },
  legacyPatch: { id: "legacyPatch", icon: "•", title: "legacyPatch", topic: "", effect: "", counter: "" },
  longTail: { id: "longTail", icon: "•", title: "longTail", topic: "", effect: "", counter: "" },
  lostWebhook: { id: "lostWebhook", icon: "•", title: "lostWebhook", topic: "", effect: "", counter: "" },
  memoryLeak: { id: "memoryLeak", icon: "•", title: "memoryLeak", topic: "", effect: "", counter: "" },
  mondayNoise: { id: "mondayNoise", icon: "•", title: "mondayNoise", topic: "", effect: "", counter: "" },
  netSplit: { id: "netSplit", icon: "•", title: "netSplit", topic: "", effect: "", counter: "" },
  nodeDown: { id: "nodeDown", icon: "•", title: "nodeDown", topic: "", effect: "", counter: "" },
  noisyShop: { id: "noisyShop", icon: "•", title: "noisyShop", topic: "", effect: "", counter: "" },
  oceanLag: { id: "oceanLag", icon: "•", title: "oceanLag", topic: "", effect: "", counter: "" },
  offlineDevice: { id: "offlineDevice", icon: "•", title: "offlineDevice", topic: "", effect: "", counter: "" },
  onSale: { id: "onSale", icon: "•", title: "onSale", topic: "", effect: "", counter: "" },
  oversell: { id: "oversell", icon: "•", title: "oversell", topic: "", effect: "", counter: "" },
  paymentRefused: { id: "paymentRefused", icon: "•", title: "paymentRefused", topic: "", effect: "", counter: "" },
  poison: { id: "poison", icon: "•", title: "poison", topic: "", effect: "", counter: "" },
  providerSlow: { id: "providerSlow", icon: "•", title: "providerSlow", topic: "", effect: "", counter: "" },
  pspOutage: { id: "pspOutage", icon: "•", title: "pspOutage", topic: "", effect: "", counter: "" },
  pspTimeout: { id: "pspTimeout", icon: "•", title: "pspTimeout", topic: "", effect: "", counter: "" },
  reconnectStorm: { id: "reconnectStorm", icon: "•", title: "reconnectStorm", topic: "", effect: "", counter: "" },
  regionDown: { id: "regionDown", icon: "•", title: "regionDown", topic: "", effect: "", counter: "" },
  releaseRush: { id: "releaseRush", icon: "•", title: "releaseRush", topic: "", effect: "", counter: "" },
  replay: { id: "replay", icon: "•", title: "replay", topic: "", effect: "", counter: "" },
  retryStorm: { id: "retryStorm", icon: "•", title: "retryStorm", topic: "", effect: "", counter: "" },
  ruleChange: { id: "ruleChange", icon: "•", title: "ruleChange", topic: "", effect: "", counter: "" },
  runawayScript: { id: "runawayScript", icon: "•", title: "runawayScript", topic: "", effect: "", counter: "" },
  schemaChange: { id: "schemaChange", icon: "•", title: "schemaChange", topic: "", effect: "", counter: "" },
  serviceDown: { id: "serviceDown", icon: "•", title: "serviceDown", topic: "", effect: "", counter: "" },
  silentTarget: { id: "silentTarget", icon: "•", title: "silentTarget", topic: "", effect: "", counter: "" },
  slowSite: { id: "slowSite", icon: "•", title: "slowSite", topic: "", effect: "", counter: "" },
  slowStart: { id: "slowStart", icon: "•", title: "slowStart", topic: "", effect: "", counter: "" },
  splitRoom: { id: "splitRoom", icon: "•", title: "splitRoom", topic: "", effect: "", counter: "" },
  sqlInjection: { id: "sqlInjection", icon: "•", title: "sqlInjection", topic: "", effect: "", counter: "" },
  storeCrash: { id: "storeCrash", icon: "•", title: "storeCrash", topic: "", effect: "", counter: "" },
  storeSlow: { id: "storeSlow", icon: "•", title: "storeSlow", topic: "", effect: "", counter: "" },
  tamperedArtifact: { id: "tamperedArtifact", icon: "•", title: "tamperedArtifact", topic: "", effect: "", counter: "" },
  tieBreak: { id: "tieBreak", icon: "•", title: "tieBreak", topic: "", effect: "", counter: "" },
  tombstones: { id: "tombstones", icon: "•", title: "tombstones", topic: "", effect: "", counter: "" },
  trending: { id: "trending", icon: "•", title: "trending", topic: "", effect: "", counter: "" },
  vulnDependency: { id: "vulnDependency", icon: "•", title: "vulnDependency", topic: "", effect: "", counter: "" },
  workerCrash: { id: "workerCrash", icon: "•", title: "workerCrash", topic: "", effect: "", counter: "" },
});
