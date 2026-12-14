import { spawnSync } from 'node:child_process';
import { readFileSync, statSync, mkdirSync, copyFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { generatedRoot } from './prepare-macos-icon.mjs';

function run(command, args, capture = false) {
  const result = spawnSync(command, args, { stdio: ['ignore', capture ? 'pipe' : 'inherit', 'inherit'], encoding: 'utf8' });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(command + ' failed: ' + result.status);
  return (result.stdout ?? '').trim();
}
if (process.platform !== 'darwin') throw new Error('Native icon verification requires macOS');
const os = run('sw_vers', ['-productVersion'], true);
if (Number(os.split('.')[0]) < 26) throw new Error('Native icon verification requires macOS 26 or newer: ' + os);
const target = process.env.BUILD_TARGET || '';
const bundleRoot = resolve('src-tauri', 'target', target, 'release', 'bundle');
const app = join(bundleRoot, 'macos', 'EX Toolbox.app');
const contents = join(app, 'Contents');
const resources = join(contents, 'Resources');
const plist = join(contents, 'Info.plist');
const key = name => run('/usr/libexec/PlistBuddy', ['-c', 'Print :' + name, plist], true);
if (key('CFBundleIdentifier') !== 'io.xzcode.mytools') throw new Error('Unexpected application identifier');
if (key('CFBundleIconName') !== 'AppIcon') throw new Error('Native AppIcon reference missing in Info.plist');
const legacy = key('CFBundleIconFile');
if (statSync(join(resources, legacy.endsWith('.icns') ? legacy : legacy + '.icns')).size === 0) throw new Error('Legacy ICNS missing');
const catalog = join(resources, 'Assets.car');
const hash = file => createHash('sha256').update(readFileSync(file)).digest('hex');
if (hash(catalog) !== hash(join(generatedRoot, 'compiled', 'Assets.car'))) throw new Error('Packaged Assets.car is not the generated brand catalog');
run('/usr/bin/codesign', ['--verify', '--deep', '--strict', '--verbose=2', app]);
const evidence = resolve('artifacts');
mkdirSync(evidence, { recursive: true });
run('xcrun', ['swift', 'scripts/render-macos-icon.swift', app, evidence]);
// Include asset catalog metadata alongside native icon renders for audit.
const meta = run('xcrun', ['assetutil', '--info', catalog], true);
const entries = JSON.parse(meta);
if (!entries.some(e => e.AssetType === 'Icon Image' && e.Name === 'AppIcon')) throw new Error('Missing native AppIcon');
const evidenceDir = join(generatedRoot, 'evidence');
mkdirSync(evidenceDir, { recursive: true });
for (const name of readdirSync(evidence).filter(n => /^macos-system-icon-\d+\.png$/.test(n))) copyFileSync(join(evidence, name), join(evidenceDir, name));
console.log('Validated signed application, native AppIcon, ICNS fallback and system icon renders on macOS ' + os);
