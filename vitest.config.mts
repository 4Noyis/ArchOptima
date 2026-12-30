import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
  // Binlerce tahta oynatan sınamalar meşgul bir bilgisayarda varsayılan 5 saniyeyi aşar.
  test: { include: ["tests/**/*.test.ts"], testTimeout: 20_000 },
});
