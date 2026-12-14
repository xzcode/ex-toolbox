import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import pkg from '../package.json';
import conf from '../src-tauri/tauri.conf.json';
import native from '../src/i18n/native.json';
import brand from '../assets/ex-brand/source.json';
import { getTool } from '../src/core/catalog';

describe('EX Toolbox branding',()=>{
 it('uses consistent public name without changing the legacy application identity',()=>{
  expect(pkg.name).toBe('ex-toolbox');
  expect(pkg.version).toBe(conf.version);
  expect(conf.productName).toBe('EX Toolbox');
  expect(conf.identifier).toBe('io.xzcode.mytools');
  expect(conf.app.windows.every(w=>w.title.startsWith('EX Toolbox'))).toBe(true);
  expect(getTool('json')?.sampleInput).toContain('"project":"EX Toolbox"');
  expect(brand.display_name).toBe('EX Toolbox');
  expect(brand.product).toBe('toolbox-ex'); // immutable pinned upstream artwork ID
 });
 it('uses the current brand in all 12 native tray dictionaries',()=>{
  expect(Object.keys(native)).toHaveLength(12);
  for(const locale of Object.values(native)){
   expect(Object.keys(locale.tray)).toContain('打开 EX Toolbox');
   expect(Object.values(locale.tray).some(v=>v.includes('Toolbox EX'))).toBe(false);
   expect(locale.tray['打开 EX Toolbox']).toContain('EX Toolbox');
  }
 });
 it('uses a monochrome template only on macOS and preserves the pinned tray icon elsewhere',()=>{
  const nativeSource=readFileSync(new URL('../src-tauri/src/lib.rs',import.meta.url),'utf8');
  const start=nativeSource.indexOf('let tray = TrayIconBuilder::with_id(');
  const tray=nativeSource.slice(start,nativeSource.indexOf('.on_menu_event(',start));
  expect(tray).toMatch(/if cfg!\(target_os = "macos"\)\s*\{\s*include_bytes!\("\.\.\/icons\/macos-tray-template\.png"\)\s*\}\s*else\s*\{\s*include_bytes!\("\.\.\/icons\/32x32\.png"\)/);
  expect(tray).toContain('.icon_as_template(cfg!(target_os = "macos"))');
  expect(existsSync(new URL('../src-tauri/icons/tray.png',import.meta.url))).toBe(false);
  const icon=readFileSync(new URL('../src-tauri/icons/32x32.png',import.meta.url));
  expect(createHash('sha256').update(icon).digest('hex')).toBe(brand.files['src-tauri/icons/32x32.png'].sha256);
  const mask=readFileSync(new URL('../src-tauri/icons/macos-tray-template.png',import.meta.url));
  expect(createHash('sha256').update(mask).digest('hex')).toBe(brand.macos_status_item.sha256);
 });

});
