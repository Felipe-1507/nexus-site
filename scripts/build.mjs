// Empacota a galáxia (src/galaxy) em assets/js/galaxy, só com o que ela usa do Three.js.
// O pós-processamento (qualidades Alta e Ultra) sai num arquivo separado, carregado só quando preciso.
import { copyFile, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { build } from 'rolldown';

const outDir = 'assets/js/galaxy';
await rm(outDir, { recursive: true, force: true });
await build({
  input: { galaxy: 'src/galaxy/galaxy.js' },
  output: {
    dir: outDir,
    format: 'esm',
    minify: true,
    entryFileNames: '[name].js',
    chunkFileNames: '[name]-[hash].js',
  },
});
// O Three.js é MIT: o aviso de copyright vai junto do código empacotado.
// (o "exports" do three não expõe o package.json: parte do arquivo principal, em build/, e sobe uma pasta)
const threeDir = path.resolve(path.dirname(createRequire(import.meta.url).resolve('three')), '..');
await copyFile(path.join(threeDir, 'LICENSE'), path.join(outDir, 'LICENSE-three.txt'));
console.log(`Galáxia empacotada em ${outDir}`);
