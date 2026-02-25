#!/usr/bin/env node
'use strict';

const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const { ensureBinary } = require('../lib/ensure-binary');
const { upscale } = require('../lib/upscale');

// ── Args ──────────────────────────────────────────────────────────────────────
const folderArg = process.argv[2];
if (!folderArg || folderArg === '--help' || folderArg === '-h') {
  console.log('Usage: pixel-snap <folder>');
  console.log('       npx pixel-snap-cli <folder>');
  console.log('\nPixel-snaps all PNGs in <folder> in-place.');
  process.exit(folderArg ? 0 : 1);
}

const folder = path.resolve(folderArg);
if (!fs.existsSync(folder) || !fs.statSync(folder).isDirectory()) {
  console.error(`Error: "${folder}" is not a directory.`);
  process.exit(1);
}

// ── Collect PNGs ──────────────────────────────────────────────────────────────
const pngs = fs.readdirSync(folder)
  .filter(f => f.toLowerCase().endsWith('.png'))
  .map(f => path.join(folder, f));

if (pngs.length === 0) {
  console.error(`No PNG files found in ${folder}`);
  process.exit(1);
}
console.log(`→ Found ${pngs.length} PNG(s) in ${folder}`);

// ── Ensure binary ─────────────────────────────────────────────────────────────
const binary = ensureBinary();

// ── Pixel-snap to temp dir ───────────────────────────────────────────────────
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pixel-snap-'));

function cleanup() {
  try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
}
process.on('exit', cleanup);
process.on('SIGINT', () => { cleanup(); process.exit(130); });
process.on('SIGTERM', () => { cleanup(); process.exit(143); });

console.log('→ Running pixel-snapper...');
for (const png of pngs) {
  const out = path.join(tmpDir, path.basename(png));
  const result = spawnSync(binary, [png, out], { stdio: 'inherit' });
  if (result.status !== 0) {
    console.error(`Error: pixel-snapper failed on ${path.basename(png)}`);
    process.exit(1);
  }
}

// ── Upscale back ─────────────────────────────────────────────────────────────
console.log('→ Upscaling back to original sizes...');
upscale(folder, tmpDir);

console.log('');
console.log(`✓ Done! ${pngs.length} image(s) processed in-place in ${folder}`);
