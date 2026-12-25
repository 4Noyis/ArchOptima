/**
 * Kaynak kütüphanesini Obsidian kasasındaki "ArchOptima Kaynaklar" klasörüyle eşitler.
 *
 *   npm run obsidian:sync [-- --dry-run]
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { loadCatalog } from "../src/lib/catalog/load";
import { FOLDER, syncObsidian } from "./lib/obsidian";

function findVault(): string {
  if (process.env.OBSIDIAN_VAULT) return process.env.OBSIDIAN_VAULT;
  const base = { darwin: path.join(os.homedir(), "Library", "Application Support"), win32: process.env.APPDATA ?? "" }[process.platform as string]
    ?? process.env.XDG_CONFIG_HOME ?? path.join(os.homedir(), ".config");
  const config = path.join(base, "obsidian", "obsidian.json");
  if (!fs.existsSync(config)) throw new Error("Obsidian kasası bulunamadı; OBSIDIAN_VAULT=/yol verin.");
  const vaults = Object.values((JSON.parse(fs.readFileSync(config, "utf8")) as { vaults?: Record<string, { path: string; open?: boolean }> }).vaults ?? {});
  const open = vaults.filter((v) => v.open);
  const pick = open.length === 1 ? open[0] : vaults.length === 1 ? vaults[0] : undefined;
  if (!pick) throw new Error("Hangi kasanın kullanılacağı belli değil; OBSIDIAN_VAULT=/yol verin.");
  return pick.path;
}

try {
  const dryRun = process.argv.includes("--dry-run");
  const vault = findVault();
  if (!fs.existsSync(path.join(vault, ".obsidian"))) throw new Error(`Obsidian kasası değil: ${vault}`);
  const r = syncObsidian({ vault, resources: loadCatalog().resources, importFile: path.join(process.cwd(), "resources", "obsidian.yaml"), dryRun });
  console.log(`${dryRun ? "Deneme (yazılmadı)" : "✓ Eşitlendi"}: ${path.join(vault, FOLDER)}`);
  console.log(`  ${r.created} yeni dosya, ${r.updated} güncellenen, ${r.added.length} kütüphaneye eklenen, ${r.matched.length} linkle eşleşen`);
  r.added.forEach((a) => console.log(`  + ${a.title} → ${a.url}`));
  r.problems.forEach((p) => console.warn(`  ⚠ ${p}`));
  if (!dryRun) loadCatalog(); // yazılan YAML'ı doğrula
  if (r.problems.length) process.exitCode = 1;
} catch (e) {
  console.error(`✗ ${(e as Error).message}`);
  process.exit(1);
}
