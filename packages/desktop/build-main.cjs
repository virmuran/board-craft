/**
 * esbuild 打包 Electron 主进程
 * 输出到项目内的 electron-dist/ 目录
 */
const esbuild = require('esbuild');
const path = require('path');
const fs = require('fs');

const outDir = path.resolve(__dirname, '..', '..', 'electron-dist');

if (!fs.existsSync(outDir)) {
  fs.mkdirSync(outDir, { recursive: true });
}

fs.writeFileSync(
  path.join(outDir, 'package.json'),
  JSON.stringify({ name: 'board-craft-launcher', main: 'main.js' }, null, 2)
);

Promise.all([
  esbuild.build({
    entryPoints: ['./src/main.ts'],
    bundle: true,
    platform: 'node',
    target: 'node20',
    external: ['electron', 'path'],
    outfile: path.join(outDir, 'main.js'),
    format: 'cjs',
  }),
  esbuild.build({
    entryPoints: ['./src/preload.ts'],
    bundle: true,
    platform: 'node',
    target: 'node20',
    external: ['electron'],
    outfile: path.join(outDir, 'preload.js'),
    format: 'cjs',
  }),
]).then(() => {
  console.log(`✅ Main process built to ${outDir}/`);
}).catch(() => process.exit(1));
