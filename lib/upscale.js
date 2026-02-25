'use strict';

const { execSync, spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const PYTHON_SCRIPT = `
import sys
from PIL import Image
import os

original_dir, snapped_dir = sys.argv[1], sys.argv[2]

for fname in sorted(os.listdir(snapped_dir)):
    if not fname.lower().endswith(".png"):
        continue
    orig_path = os.path.join(original_dir, fname)
    snap_path = os.path.join(snapped_dir, fname)
    if not os.path.exists(orig_path):
        print(f"  SKIP {fname}: original not found")
        continue
    orig_size = Image.open(orig_path).size
    snapped = Image.open(snap_path)
    upscaled = snapped.resize(orig_size, Image.NEAREST)
    upscaled.save(orig_path)
    print(f"  {fname}: {snapped.size[0]}x{snapped.size[1]} -> {orig_size[0]}x{orig_size[1]}")
`;

function upscale(originalDir, snappedDir) {
  const tmpScript = path.join(os.tmpdir(), `pixel-snap-upscale-${process.pid}.py`);
  fs.writeFileSync(tmpScript, PYTHON_SCRIPT);

  try {
    _runPython(tmpScript, originalDir, snappedDir);
  } finally {
    try { fs.unlinkSync(tmpScript); } catch {}
  }
}

function _runPython(scriptPath, originalDir, snappedDir) {
  const result = spawnSync('python3', [scriptPath, originalDir, snappedDir], {
    stdio: ['ignore', 'pipe', 'pipe'],
    encoding: 'utf8',
  });

  if (result.status === 0) {
    process.stdout.write(result.stdout);
    return;
  }

  const stderr = result.stderr || '';

  // If Pillow is missing, install it and retry once
  if (stderr.includes('No module named') && stderr.includes('PIL')) {
    console.log('→ Pillow not found. Installing...');
    execSync('python3 -m pip install Pillow -q', { stdio: 'inherit' });

    const retry = spawnSync('python3', [scriptPath, originalDir, snappedDir], {
      stdio: ['ignore', 'pipe', 'pipe'],
      encoding: 'utf8',
    });
    if (retry.status === 0) {
      process.stdout.write(retry.stdout);
      return;
    }
    throw new Error(`Upscale failed after installing Pillow:\n${retry.stderr}`);
  }

  throw new Error(`Upscale failed:\n${stderr}`);
}

module.exports = { upscale };
