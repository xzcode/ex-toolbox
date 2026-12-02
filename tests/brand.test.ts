import { describe, expect, it } from 'vitest';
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
});
