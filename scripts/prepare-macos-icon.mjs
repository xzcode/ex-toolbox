// Generate the native Icon Composer catalog from the approved EX Brand V2.4
// raster. This is packaging adaptation, not a replacement of the shared art.
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, rmSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { fullBleedMacLayer } from './mac-icon-layer.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
export const generatedRelative = 'icons/macos-generated';
export const catalogRelative = generatedRelative + '/compiled/Assets.car';
export const generatedRoot = join(root, 'src-tauri', generatedRelative);

export function checkedBrandImage() {
  const manifest = JSON.parse(readFileSync(join(root, 'assets/ex-brand/source.json'), 'utf8'));
  const source = 'src-tauri/icons/icon.png';
  const original = readFileSync(join(root, source));
  const expected = manifest.files[source].sha256;
  if (createHash('sha256').update(original).digest('hex') !== expected) {
    throw new Error('EX Brand source hash mismatch; refusing to generate an unapproved icon');
  }
  return original;
}

export function prepareIconDocument(output = generatedRoot) {
  const layer = fullBleedMacLayer(checkedBrandImage());
  const document = join(output, 'AppIcon.icon');
  mkdirSync(join(document, 'Assets'), { recursive: true });
  writeFileSync(join(document, 'Assets', 'EXToolbox.png'), layer.png);
  // System applies the rounded-square mask and shell material. Do not add
  // a second glass layer, shadow, or rounded-square inset to the existing art.
  const composition = {
    fill: { solid: 'srgb:0.10980,0.09412,0.39216,1.00000' },
    groups: [{
      layers: [{ 'image-name': 'EXToolbox.png', name: 'EX Toolbox', glass: false,
        position: { scale: 1, 'translation-in-points': [0, 0] } }],
      shadow: { kind: 'none', opacity: 0 },
      translucency: { enabled: false, value: 0 },
      specular: false,
    }],
    'supported-platforms': { squares: 'shared' },
  };
  writeFileSync(join(document, 'icon.json'), JSON.stringify(composition, null, 2) + '\n');
  console.log('Prepared full-bleed macOS icon from pinned artwork:', layer.bounds);
  return document;
}

function run(command, args, capture = false) {
  const result = spawnSync(command, args, {
    // actool can fail if invoked with an invalid inherited standard input.
    stdio: ['ignore', capture ? 'pipe' : 'inherit', 'inherit'],
    encoding: 'utf8',
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(command + ' failed: ' + result.status);
  return result.stdout ?? '';
}

export function prepareMacIcon() {
  if (process.platform !== 'darwin') throw new Error('Icon Composer compilation requires macOS and Xcode 26+');
  const document = prepareIconDocument();
  const out = join(generatedRoot, 'compiled');
  mkdirSync(out, { recursive: true });
  const catalog = join(out, 'Assets.car');
  // A previous successful build must not conceal a failed new compilation.
  rmSync(catalog, { force: true });
  const xcode = run('xcodebuild', ['-version'], true);
  const major = Number(/^Xcode\s+(\d+)/m.exec(xcode)?.[1]);
  if (!Number.isInteger(major) || major < 26) throw new Error('Xcode 26 or newer is required for native macOS app icons: ' + xcode);
  run('xcrun', ['actool', document, '--compile', out, '--output-format', 'human-readable-text',
    '--notices', '--warnings', '--output-partial-info-plist', join(out, 'assetcatalog_generated_info.plist'),
    '--app-icon', 'AppIcon', '--include-all-app-icons', '--enable-on-demand-resources', 'NO',
    '--development-region', 'en', '--target-device', 'mac', '--minimum-deployment-target', '26.0',
    '--platform', 'macosx']);
  if (statSync(catalog).size === 0) throw new Error('actool did not generate a usable Assets.car');
  const entries = JSON.parse(run('xcrun', ['assetutil', '--info', catalog], true));
  if (!Array.isArray(entries) || !entries.some(e => e.AssetType === 'Icon Image' && e.Name === 'AppIcon')) {
    throw new Error('Native AppIcon is absent from the compiled asset catalog');
  }
  console.log('Compiled and inspected AppIcon Assets.car using ' + xcode.trim());
  return catalogRelative;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  if (process.argv.includes('--document-only')) prepareIconDocument();
  else prepareMacIcon();
}
