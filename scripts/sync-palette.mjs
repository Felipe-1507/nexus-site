// Gera assets/css/tokens.css a partir da paleta do app (src/shared/palette.ts do Nexus).
// O site não define cores próprias: tudo sai daqui. Rode de novo quando a paleta do app mudar.
//
// Uso: node scripts/sync-palette.mjs [caminho do repositório do Nexus]   (padrão: ../nexus)
// Precisa do Node 22.18+ ou 24, que lê TypeScript sem compilar.

import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const appRoot = path.resolve(process.argv[2] ?? path.join(here, '..', '..', 'nexus'));
const source = path.join(appRoot, 'src', 'shared', 'palette.ts');
const { DEFAULT_PALETTE, DARK_VARIANTS, PALETTE_TOKENS } = await import(pathToFileURL(source).href);

const lines = [
  '/* Gerado por scripts/sync-palette.mjs a partir de src/shared/palette.ts do Nexus. Não edite à mão. */',
  ':root {',
  '  color-scheme: dark;',
  '  /* Tema escuro padrão do app */',
  ...PALETTE_TOKENS.map((t) => `  --${t}: ${DEFAULT_PALETTE.dark[t]};`),
  '  /* Fundo preto da galáxia nas qualidades Alta e Ultra (variação "Preto") */',
  `  --void: ${DARK_VARIANTS.preto.colors.bg};`,
  '  /* Cores dos sistemas solares (o núcleo usa a primeira) */',
  ...DEFAULT_PALETTE.galaxy.map((c, i) => `  --galaxy-${i}: ${c};`),
  '}',
  '',
];

const out = path.join(here, '..', 'assets', 'css', 'tokens.css');
writeFileSync(out, lines.join('\n'));
console.log(`tokens.css gerado de ${source}`);
