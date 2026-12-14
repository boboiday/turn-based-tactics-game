// Emberline Tactics — make.fun entry builder.
// Copies the static game and screenshots next to this file into the output
// directory, then asks the vendored helper to build the dossier manifest.
import { cpSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-game.ts";

const CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function main(): void {
  const here = dirname(fileURLToPath(import.meta.url));
  const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
  mkdirSync(outDir, { recursive: true });

  if (!existsSync(join(here, "game", "index.html"))) {
    throw new Error("game/index.html is missing — nothing playable to package");
  }
  for (const part of ["game", "screenshots"]) {
    const src = join(here, part);
    if (!existsSync(src)) throw new Error(`missing required directory: ${part}`);
    cpSync(src, join(outDir, part), { recursive: true, force: true });
    console.log(`copied ${part}/ -> ${join(outDir, part)}`);
  }

  const dossier = buildDossier(outDir, CAPS);
  const bytes =
    typeof dossier === "string" ? Buffer.from(dossier, "utf8") : Buffer.from(dossier as Uint8Array);
  writeFileSync(join(outDir, "dossier.json"), bytes);
  console.log(`wrote dossier.json (${bytes.length} bytes) to ${outDir}`);
}

try {
  main();
} catch (err) {
  console.error("Emberline Tactics build failed:", err instanceof Error ? err.message : err);
  process.exit(1);
}
