// Entry builder for Lantern Bay Grand Prix.
// Copies game/ and screenshots/ into the output directory (MAKEFUN_OUTPUT_DIR
// or /output) and writes dossier.json using the vendored make.fun builder,
// so the submitted dossier always matches the shipped files byte for byte.

import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

function copyTree(name: string): void {
  const source = join(here, name);
  const target = join(outputDir, name);
  if (!existsSync(source)) {
    throw new Error(`missing ${name}/ next to main.ts`);
  }
  rmSync(target, { recursive: true, force: true });
  cpSync(source, target, { recursive: true });
}

mkdirSync(outputDir, { recursive: true });
copyTree('game');
copyTree('screenshots');

const dossier = buildDossier(outputDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000,
});
writeFileSync(join(outputDir, 'dossier.json'), dossier);

console.log(`Lantern Bay Grand Prix built into ${outputDir}`);
console.log(`dossier.json: ${dossier.byteLength} bytes`);
