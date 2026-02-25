#!/usr/bin/env node
'use strict';

const { execSync, spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const CACHE_PATH = path.join(os.homedir(), '.pixel-snapper', 'target', 'release', 'spritefusion-pixel-snapper');
const REPO_URL = 'https://github.com/Hugo-Dz/spritefusion-pixel-snapper.git';
const REPO_DIR = path.join(os.homedir(), '.pixel-snapper');

function ensureBinary() {
  // Fast path: already built and cached
  if (fs.existsSync(CACHE_PATH)) {
    fs.chmodSync(CACHE_PATH, 0o755);
    return CACHE_PATH;
  }

  const platform = process.platform;
  const arch = process.arch;

  // Bundled binary path (inside this package)
  const bundledKey = `${platform === 'darwin' ? 'darwin' : platform}-${arch}`;
  const bundledPath = path.join(__dirname, '..', 'bin', 'platforms', bundledKey);

  if (fs.existsSync(bundledPath)) {
    console.log(`→ Using bundled binary for ${bundledKey}`);
    fs.mkdirSync(path.dirname(CACHE_PATH), { recursive: true });
    fs.copyFileSync(bundledPath, CACHE_PATH);
    fs.chmodSync(CACHE_PATH, 0o755);
    return CACHE_PATH;
  }

  // Source build fallback
  console.log('→ No pre-built binary for your platform. Building from source (one-time)...');

  // Ensure Rust/cargo is available
  let cargoEnv = process.env;
  const cargoEnvFile = path.join(os.homedir(), '.cargo', 'env');
  if (!hasCommand('cargo')) {
    if (fs.existsSync(cargoEnvFile)) {
      // Source cargo env by reading PATH additions
      try {
        const envOut = execSync(`bash -c 'source "${cargoEnvFile}" && printenv PATH'`, { encoding: 'utf8' }).trim();
        cargoEnv = { ...process.env, PATH: envOut };
      } catch {}
    }
    if (!hasCommand('cargo', cargoEnv)) {
      console.log('→ Rust not found. Installing via rustup...');
      execSync('curl --proto \'=https\' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y', {
        stdio: 'inherit',
        shell: true,
      });
      const envOut = execSync(`bash -c 'source "${cargoEnvFile}" && printenv PATH'`, { encoding: 'utf8' }).trim();
      cargoEnv = { ...process.env, PATH: envOut };
    }
  }

  // Clone repo if needed
  if (!fs.existsSync(REPO_DIR)) {
    console.log(`→ Cloning pixel-snapper repo...`);
    execSync(`git clone ${REPO_URL} "${REPO_DIR}"`, { stdio: 'inherit', env: cargoEnv });
  }

  // Build
  console.log('→ Running cargo build --release (this may take a minute)...');
  execSync('cargo build --release', { cwd: REPO_DIR, stdio: 'inherit', env: cargoEnv });
  console.log('→ Binary ready.');

  fs.chmodSync(CACHE_PATH, 0o755);
  return CACHE_PATH;
}

function hasCommand(cmd, env) {
  const result = spawnSync(cmd, ['--version'], { env: env || process.env, shell: false });
  return result.status === 0;
}

module.exports = { ensureBinary };
