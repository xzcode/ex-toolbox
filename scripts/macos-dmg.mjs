// Verify the shipped DMG, not Tauri's intermediate .app: the DMG bundler
// removes that intermediate directory after completing a DMG-only build.
import { mkdtempSync, mkdirSync, rmSync, rmdirSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export function macArchitecture(target = '', arch = process.arch) {
  const triple = target || ({ arm64: 'aarch64-apple-darwin', x64: 'x86_64-apple-darwin' })[arch];
  if (triple !== 'aarch64-apple-darwin' && triple !== 'x86_64-apple-darwin') {
    throw new Error('Unsupported macOS target: ' + triple);
  }
  return triple.startsWith('aarch64')
    ? { target: triple, cpu: 'aarch64', macho: 'arm64' }
    : { target: triple, cpu: 'x86_64', macho: 'x86_64' };
}

export function dmgFilename(productName, version, target, arch = process.arch) {
  // Tauri uses x64 for the Intel DMG basename, but x86_64 for the
  // Rust target. Do not infer the bundler's filename from the target triple.
  const { cpu } = macArchitecture(target, arch);
  return productName + '_' + version + '_' + (cpu === 'x86_64' ? 'x64' : cpu) + '.dmg';
}

export function macIconEvidenceNames(target, arch = process.arch) {
  const { cpu } = macArchitecture(target, arch);
  return {
    render: side => 'macos-system-icon-' + cpu + '-' + side + '.png',
    report: 'macos-icon-verification-' + cpu + '.json',
  };
}

// Optional Tauri updater archives can share a product-only filename across
// the two Mac architectures. Keep archive and signature names paired.
export function installerAssetName(name, target) {
  if (!target.endsWith('-apple-darwin')) return name;
  const { cpu } = macArchitecture(target);
  // Keep the published Intel asset name explicit and consistent with the
  // architecture-qualified report. Renaming never changes the DMG bytes.
  if (cpu === 'x86_64') name = name.replace(/_x64\.dmg(\.sig)?$/, '_x86_64.dmg$1');
  return name.replace(/\.app\.tar\.gz(\.sig)?$/, '_' + cpu + '.app.tar.gz$1');
}

export function assertMachOArchitecture(output, expected) {
  const actual = output.trim().split(/\s+/);
  if (actual.length !== 1 || actual[0] !== expected) {
    throw new Error('Wrong packaged executable architecture: expected ' + expected + ', got ' + output);
  }
}

export function withDmgApp(dmg, productName, run, verify) {
  if (!statSync(dmg).isFile()) throw new Error('Expected a completed DMG: ' + dmg);
  const scratch = mkdtempSync(join(tmpdir(), 'ex-toolbox-dmg-'));
  const mount = join(scratch, 'volume');
  const installed = join(scratch, 'installed');
  mkdirSync(mount);
  mkdirSync(installed);
  let attached = false;
  try {
    run('/usr/bin/hdiutil', ['attach', '-readonly', '-nobrowse', '-noautoopen', '-mountpoint', mount, dmg]);
    attached = true;
    const source = join(mount, productName + '.app');
    if (!statSync(join(source, 'Contents', 'Info.plist')).isFile()) {
      throw new Error('Application missing from final DMG: ' + source);
    }
    const app = join(installed, productName + '.app');
    // ditto preserves the signed app's resource forks and extended attributes.
    // Render the copied app after ejecting the disk, just like an installation.
    run('/usr/bin/ditto', [source, app]);
    run('/usr/bin/hdiutil', ['detach', mount]);
    attached = false;
    console.log('Inspecting application copied from final DMG: ' + dmg);
    return verify(app);
  } finally {
    // Never recursively remove a mount point, even if attach/detach failed.
    // If detachment fails, propagate the error and leave the mount untouched.
    try {
      if (attached) run('/usr/bin/hdiutil', ['detach', mount]);
    } finally {
      rmSync(installed, { recursive: true, force: true });
      // rmdir fails safely if the disk is still mounted or nonempty.
      // hdiutil may remove the mount directory itself after ejection.
      try { rmdirSync(mount); } catch (error) {
        if (error.code !== 'ENOENT') throw error;
      }
      rmdirSync(scratch);
    }
  }
}
