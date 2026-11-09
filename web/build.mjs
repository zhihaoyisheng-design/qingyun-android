import { build } from 'esbuild';

await build({
  entryPoints: ['src/dsh-bridge.js'],
  bundle: true,
  outfile: '../app/src/main/assets/dsh-bridge.js',
  platform: 'browser',
  format: 'iife',
  target: ['es2020'],
  minify: true,
  sourcemap: false,
  legalComments: 'none'
});
