import { spawnSync } from 'node:child_process';
import { readFileSync, statSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve, basename } from 'node:path';
import { createHash } from 'node:crypto';
import { generatedRoot } from './prepare-macos-icon.mjs';
import { dmgFilename, withDmgApp, macArchitecture, macIconEvidenceNames, assertMachOArchitecture, installerAssetName } from './macos-dmg.mjs';

function run(command, args, capture = false) {
  const result = spawnSync(command, args, {
    stdio: ['ignore', capture ? 'pipe' : 'inherit', 'inherit'],
    encoding: 'utf8'
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(command + ' ' + args.join(' ') + ' failed: ' + result.status);
  return (result.stdout ?? '').trim();
}

if (process.platform !== 'darwin') throw new Error('Native icon verification requires macOS');
const os = run('sw_vers', ['-productVersion'], true);
if (Number(os.split('.')[0]) < 26) throw new Error('Native icon verification requires macOS 26 or newer: ' + os);
const config = JSON.parse(readFileSync(new URL('../src-tauri/tauri.conf.json', import.meta.url), 'utf8'));
const target = process.env.BUILD_TARGET || '';
const architecture = macArchitecture(target);
const evidenceNames = macIconEvidenceNames(target);
const bundleRoot = resolve('src-tauri', 'target', target, 'release', 'bundle');
const dmg = join(bundleRoot, 'dmg', dmgFilename(config.productName, config.version, target));
const hash = file => createHash('sha256').update(readFileSync(file)).digest('hex');
const dmgHash = hash(dmg);
const evidence = resolve('artifacts');
mkdirSync(evidence, { recursive: true });

withDmgApp(dmg, config.productName, run, app => {
  const contents = join(app, 'Contents');
  const resources = join(contents, 'Resources');
  const plist = join(contents, 'Info.plist');
  const key = name => run('/usr/libexec/PlistBuddy', ['-c', 'Print :' + name, plist], true);
  if (key('CFBundleIdentifier') !== config.identifier) throw new Error('Unexpected application identifier');
  if (key('CFBundleShortVersionString') !== config.version) throw new Error('Unexpected packaged application version');
  const executable = key('CFBundleExecutable');
  if (basename(executable) !== executable) throw new Error('Unexpected executable reference');
  const binary = join(contents, 'MacOS', executable);
  const actualArchitecture = run('/usr/bin/lipo', ['-archs', binary], true);
  assertMachOArchitecture(actualArchitecture, architecture.macho);
  console.log('Verified packaged Mach-O architecture: ' + actualArchitecture);
  if (key('CFBundleIconName') !== 'AppIcon') throw new Error('Native AppIcon reference missing in Info.plist');
  const legacy = key('CFBundleIconFile');
  if (basename(legacy) !== legacy) throw new Error('Unexpected legacy icon reference');
  const legacyPath = join(resources, legacy.endsWith('.icns') ? legacy : legacy + '.icns');
  if (!statSync(legacyPath).isFile() || statSync(legacyPath).size === 0) throw new Error('Legacy ICNS missing');
  if (hash(legacyPath) !== hash(resolve('src-tauri/icons/icon.icns'))) throw new Error('Legacy ICNS differs from pinned original');
  const catalog = join(resources, 'Assets.car');
  if (hash(catalog) !== hash(join(generatedRoot, 'compiled', 'Assets.car'))) {
    throw new Error('Packaged Assets.car is not the generated brand catalog');
  }
  run('/usr/bin/codesign', ['--verify', '--deep', '--strict', '--verbose=2', app]);
  const meta = run('xcrun', ['assetutil', '--info', catalog], true);
  const entries = JSON.parse(meta);
  if (!Array.isArray(entries) || !entries.some(e => e.AssetType === 'Icon Image' && e.Name === 'AppIcon')) {
    throw new Error('Missing native AppIcon');
  }
  console.log('Verified signed DMG application, pinned legacy icon and native AppIcon on macOS ' + os);
  run('xcrun', ['swift', 'scripts/render-macos-icon.swift', app, evidence, architecture.cpu]);
  for (const side of [64, 512]) {
    if (statSync(join(evidence, evidenceNames.render(side))).size === 0) {
      throw new Error('Missing native render evidence at ' + side + 'px');
    }
  }
  writeFileSync(join(evidence, evidenceNames.report), JSON.stringify({
    os, target: architecture.target, architecture: architecture.macho, bundleIdentifier: config.identifier, version: config.version,
    dmg: installerAssetName(basename(dmg), architecture.target), nativeDmg: basename(dmg),
    dmgSha256: dmgHash, catalogSha256: hash(catalog),
    legacyIconSha256: hash(legacyPath), appIcon: 'AppIcon', renderSizes: [64, 512],
    signatureVerified: true, nativeRenderGatePassed: true
  }, null, 2) + '\n');
});
if (hash(dmg) !== dmgHash) throw new Error('DMG bytes changed during verification');
console.log('Final DMG passed signature, native icon resources and system-resolved icon rendering checks.');
