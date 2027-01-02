// Bundle Orbit's TypeScript engine (src/services/astro.ts, kerala.ts,
// cities.ts) into engine.mjs using the esbuild already present in the root
// node_modules (via Vite). No new dependencies.
// Usage: node build.mjs   (or: npm run build)
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(here, '..', '..', 'package.json'));
let esbuild;
try {
  esbuild = require('esbuild');
} catch {
  console.error(
    'esbuild not found in root node_modules. Run `npm install` in the ' +
    'repository root first (esbuild ships with Vite).');
  process.exit(1);
}

await esbuild.build({
  entryPoints: [join(here, 'engine-entry.ts')],
  outfile: join(here, 'engine.mjs'),
  bundle: true,
  format: 'esm',
  platform: 'node',
  target: 'node18',
  logLevel: 'info',
});
console.log('Built services/astrology/engine.mjs from src/services/*.ts');
