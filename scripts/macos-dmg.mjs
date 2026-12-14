// Verify the shipped DMG, not Tauri's intermediate .app: the DMG bundler
// removes that intermediate directory after completing a DMG-only build.
import { mkdtempSync, mkdirSync, rmSync, rmdirSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export function dmgFilename(productName, version, target, arch = process.arch) {
  const cpu = target ? target.split('-')[0] : ({ arm64: 'aarch64', x64: 'x86_64' })[arch];
  if (!['aarch64', 'x86_64'].includes(cpu)) throw new Error('Unsupported macOS architecture: ' + cpu);
  return productName + '_' + version + '_' + cpu + '.dmg';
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
