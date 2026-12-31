import { readFileSync, writeFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

/** A library contains the raw U+FFFD character, which some hosts mistake for a damaged file. Write it as an escape instead. */
const escapeReplacementChar: Plugin = {
  name: 'escape-replacement-char',
  writeBundle(o) { const f = `${o.dir}/index.html`; writeFileSync(f, readFileSync(f, 'utf8').replaceAll('\uFFFD', '\\uFFFD')); },
};
// Everything is inlined into one index.html so the app can be opened by double-clicking the file.
export default defineConfig({ plugins: [react(), viteSingleFile(), escapeReplacementChar], build: { target: 'es2022' } });
