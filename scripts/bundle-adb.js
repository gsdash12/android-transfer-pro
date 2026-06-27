const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

function log(...s){ console.log('[bundle-adb]', ...s); }

const outDir = path.join(__dirname, '..', 'resources', 'adb');
if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });

// 1) honor env var LOCAL_ADB_PATH
let adbPath = process.env.LOCAL_ADB_PATH;

// 2) try common SDK location
if (!adbPath) {
  const sdkPossible = [
    path.join(process.env.USERPROFILE || '', 'AppData', 'Local', 'Android', 'Sdk', 'platform-tools', 'adb.exe'),
    path.join('C:', 'Android', 'platform-tools', 'adb.exe')
  ];
  for (const p of sdkPossible) if (p && fs.existsSync(p)) { adbPath = p; break; }
}

// 3) try PATH via where (Windows)
if (!adbPath) {
  try {
    const r = spawnSync('where', ['adb'], { encoding: 'utf8' });
    if (r.status === 0 && r.stdout) {
      adbPath = r.stdout.split(/\r?\n/)[0].trim();
    }
  } catch (e) {}
}

if (!adbPath || !fs.existsSync(adbPath)) {
  log('No adb found. Skipping bundle. To bundle, set LOCAL_ADB_PATH environment variable to adb.exe path.');
  process.exit(0);
}

const dest = path.join(outDir, path.basename(adbPath));
fs.copyFileSync(adbPath, dest);
log('Copied adb to', dest);
// make executable bit where relevant
try { fs.chmodSync(dest, 0o755); } catch (e) {}

console.log('Done');
