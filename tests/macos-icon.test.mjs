import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { decodeRgbaPng, opaqueBounds, fullBleedMacLayer } from '../scripts/mac-icon-layer.mjs';
import { checkedBrandImage, prepareIconDocument } from '../scripts/prepare-macos-icon.mjs';

test('locked platform icon exports are all preserved', () => {
  const manifest = JSON.parse(readFileSync(new URL('../assets/ex-brand/source.json', import.meta.url), 'utf8'));
  for (const [path, record] of Object.entries(manifest.files)) {
    assert.equal(createHash('sha256').update(readFileSync(new URL('../' + path, import.meta.url))).digest('hex'), record.sha256, path);
  }
});
test('macOS layer is deterministic, opaque and edge-to-edge with original purple art', () => {
  const source = checkedBrandImage();
  const input = decodeRgbaPng(source);
  const bounds = opaqueBounds(input);
  assert.ok(bounds.left > 0 && bounds.top > 0, 'source must have the legacy transparent margin');
  const a = fullBleedMacLayer(source);
  const b = fullBleedMacLayer(source);
  assert.deepEqual(a.png, b.png);
  const im = decodeRgbaPng(a.png);
  assert.equal(im.width, 1024);
  assert.equal(im.height, 1024);
  assert.deepEqual(opaqueBounds(im), { left: 0, top: 0, right: 1023, bottom: 1023, width: 1024, height: 1024 });
  for (let i = 3; i < im.pixels.length; i += 4) assert.equal(im.pixels[i], 255);
  for (const y of [400, 512, 600]) for (const x of [0, 1023]) {
    const i = 4 * (y * im.width + x);
    assert.ok(im.pixels[i + 2] - im.pixels[i + 1] > 35, 'purple art must extend to both edges');
  }
});
test('Icon Composer document applies only the system mask', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ex-toolbox-icon-test-'));
  try {
    const doc = prepareIconDocument(dir);
    const c = JSON.parse(readFileSync(join(doc, 'icon.json'), 'utf8'));
    assert.equal(c['supported-platforms'].squares, 'shared');
    assert.equal(c.groups.length, 1);
    assert.equal(c.groups[0].layers.length, 1);
    assert.equal(c.groups[0].layers[0].position.scale, 1);
    assert.equal(c.groups[0].layers[0].glass, false);
    assert.equal(c.groups[0].shadow.kind, 'none');
    assert.equal(c.groups[0].translucency.enabled, false);
    assert.deepEqual(readFileSync(join(doc, 'Assets', 'EXToolbox.png')), fullBleedMacLayer(checkedBrandImage()).png);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

import { cpSync, existsSync, mkdirSync, writeFileSync, readdirSync } from 'node:fs';
import { dmgFilename, withDmgApp, macArchitecture, macIconEvidenceNames, installerAssetName, assertMachOArchitecture } from '../scripts/macos-dmg.mjs';

test('DMG path uses the exact product version and architecture, never a stale .app', () => {
  assert.equal(dmgFilename('EX Toolbox', '0.9.3', 'aarch64-apple-darwin'), 'EX Toolbox_0.9.3_aarch64.dmg');
  assert.equal(dmgFilename('EX Toolbox', '0.9.3', '', 'x64'), 'EX Toolbox_0.9.3_x64.dmg');
  assert.throws(() => dmgFilename('EX Toolbox', '0.9.3', 'riscv64-apple-darwin'));
});

test('verification copies from read-only DMG, ejects before render, and cleans scratch even on render failure', () => {
  const fixture = mkdtempSync(join(tmpdir(), 'ex-toolbox-dmg-fixture-'));
  try {
    const dmg = join(fixture, 'EX Toolbox_0.9.3_aarch64.dmg');
    writeFileSync(dmg, 'synthetic image used only for mocked command test');
    for (const failRender of [false, true]) {
      const calls = [];
      let mount;
      let installed;
      const fakeRun = (command, args) => {
        calls.push([command, args]);
        if (command.endsWith('/hdiutil') && args[0] === 'attach') {
          assert.ok(args.includes('-readonly'));
          assert.equal(args.at(-1), dmg);
          mount = args[args.indexOf('-mountpoint') + 1];
          const contents = join(mount, 'EX Toolbox.app', 'Contents');
          mkdirSync(contents, { recursive: true });
          writeFileSync(join(contents, 'Info.plist'), 'test');
        } else if (command.endsWith('/ditto')) {
          installed = args[1];
          cpSync(args[0], args[1], { recursive: true });
        } else if (command.endsWith('/hdiutil') && args[0] === 'detach') {
          assert.equal(args[1], mount);
          for (const item of readdirSync(mount)) rmSync(join(mount, item), { recursive: true, force: true });
          if (failRender) rmSync(mount, { recursive: true, force: true });
        } else assert.fail('Unexpected command: ' + command);
      };
      const verify = app => {
        assert.equal(app, installed);
        assert.ok(existsSync(join(app, 'Contents', 'Info.plist')));
        assert.equal(calls.at(-1)[1][0], 'detach');
        if (failRender) throw Error('native render gate failed');
        return 'verified';
      };
      const call = () => withDmgApp(dmg, 'EX Toolbox', fakeRun, verify);
      if (failRender) assert.throws(call, /native render gate failed/);
      else assert.equal(call(), 'verified');
      assert.equal(calls.length, 3);
      assert.equal(existsSync(mount), false);
      assert.equal(existsSync(installed), false);
    }
  } finally { rmSync(fixture, { recursive: true, force: true }); }
});

test('macOS status glyph is a 2x monochrome transparent cube mask, not a colored app tile',()=>{
  const manifest=JSON.parse(readFileSync(new URL('../assets/ex-brand/source.json',import.meta.url),'utf8'));
  const status=manifest.macos_status_item;
  const png=readFileSync(new URL('../'+status.file,import.meta.url));
  assert.equal(createHash('sha256').update(png).digest('hex'),status.sha256);
  assert.equal(status.logical_height_pt,18);
  assert.equal(status.template,true);
  const im=decodeRgbaPng(png);
  assert.equal(im.width,36);
  assert.equal(im.height,36);
  let visible=0,opaque=0;
  for(let i=0;i<im.pixels.length;i+=4){
    const [r,g,b,a]=im.pixels.subarray(i,i+4);
    if(a>0){visible++;assert.equal(r+g+b,0,'template must be black, not a colored tile');}
    if(a===255)opaque++;
  }
  assert.ok(opaque>300&&visible<1000,'mask must be legible without a full-square background');
  const alpha=(x,y)=>im.pixels[(y*36+x)*4+3];
  for(let p=0;p<36;p++){
    assert.equal(alpha(0,p),0);assert.equal(alpha(35,p),0);
    assert.equal(alpha(p,0),0);assert.equal(alpha(p,35),0);
  }
  assert.equal(alpha(18,26),0,'cube center seam stays transparent');
  assert.equal(alpha(9,24),255);
  assert.equal(alpha(27,24),255);
  assert.equal(alpha(18,10),255);
});

test('Apple Silicon and Intel Mac use distinct native targets, DMGs and icon evidence', () => {
  const arm = 'aarch64-apple-darwin', intel = 'x86_64-apple-darwin';
  assert.deepEqual(macArchitecture(arm), { target: arm, cpu: 'aarch64', macho: 'arm64' });
  assert.deepEqual(macArchitecture(intel), { target: intel, cpu: 'x86_64', macho: 'x86_64' });
  assert.throws(() => macArchitecture('x86_64-unknown-linux-gnu'));
  const names = [];
  for (const target of [arm, intel]) {
    const evidence = macIconEvidenceNames(target);
    names.push(dmgFilename('EX Toolbox','0.9.5',target), evidence.report, evidence.render(64), evidence.render(512));
  }
  assert.equal(new Set(names).size, 8);
  assert.ok(names.includes('EX Toolbox_0.9.5_x64.dmg'));
  assert.equal(installerAssetName(dmgFilename('EX Toolbox','0.9.5',intel),intel),'EX Toolbox_0.9.5_x86_64.dmg');
  assert.equal(installerAssetName('EX Toolbox_0.9.5_x64.dmg.sig',intel),'EX Toolbox_0.9.5_x86_64.dmg.sig');
  assert.equal(installerAssetName(dmgFilename('EX Toolbox','0.9.5',arm),arm),'EX Toolbox_0.9.5_aarch64.dmg');
  assert.ok(names.includes('macos-icon-verification-x86_64.json'));
  assert.ok(names.includes('macos-system-icon-aarch64-64.png'));
  assert.doesNotThrow(() => assertMachOArchitecture('arm64','arm64'));
  assert.doesNotThrow(() => assertMachOArchitecture('x86_64','x86_64'));
  assert.throws(() => assertMachOArchitecture('arm64','x86_64'), /Wrong packaged executable architecture/);
  assert.throws(() => assertMachOArchitecture('x86_64 arm64','x86_64'), /Wrong packaged executable architecture/);
});

test('optional macOS updater archive and signature names remain paired and architecture-specific', () => {
  const name = 'EX Toolbox.app.tar.gz';
  for (const target of ['aarch64-apple-darwin','x86_64-apple-darwin']) {
    const archive = installerAssetName(name,target);
    assert.ok(archive.includes('_'+macArchitecture(target).cpu+'.app.tar.gz'));
    assert.equal(installerAssetName(name+'.sig',target),archive+'.sig');
    assert.equal(installerAssetName('EX Toolbox_0.9.5_x86_64.dmg',target),'EX Toolbox_0.9.5_x86_64.dmg');
  }
  assert.equal(installerAssetName('EX Toolbox_0.9.5_x64-setup.exe','x86_64-pc-windows-msvc'),'EX Toolbox_0.9.5_x64-setup.exe');
});

test('CI builds Intel Mac natively alongside the other three platforms', async () => {
  const { parse } = await import('yaml');
  const workflow = parse(readFileSync(new URL('../.github/workflows/desktop.yml',import.meta.url),'utf8'));
  const targets = workflow.jobs.desktop.strategy.matrix.include;
  assert.equal(targets.length,4);
  assert.deepEqual(targets.find(t=>t.target==='x86_64-apple-darwin'), {os:'macos-26-intel',target:'x86_64-apple-darwin',bundle:'dmg',label:'macOS-Intel'});
  assert.equal(targets.find(t=>t.target==='aarch64-apple-darwin').os,'macos-26');
});

test('collector finds real Tauri Intel DMG name and emits the canonical asset and exact SHA-256', () => {
  // A synthetic byte fixture tests naming and collection, not macOS runtime.
  const fixture = mkdtempSync(join(tmpdir(), 'ex-toolbox-intel-collect-'));
  try {
    const target = 'x86_64-apple-darwin';
    const dir = join(fixture, 'src-tauri', 'target', target, 'release', 'bundle', 'dmg');
    mkdirSync(dir, {recursive:true});
    const nativeName = dmgFilename('EX Toolbox','0.9.5',target);
    assert.equal(nativeName,'EX Toolbox_0.9.5_x64.dmg');
    const bytes = Buffer.from('synthetic Intel DMG bytes');
    writeFileSync(join(dir, nativeName),bytes);
    execFileSync(process.execPath,[fileURLToPath(new URL('../scripts/collect-artifacts.mjs',import.meta.url))],{
      cwd:fixture, env:{...process.env, BUILD_TARGET:target}, stdio:'pipe'
    });
    const artifacts = join(fixture,'artifacts');
    const publishedName = 'EX Toolbox_0.9.5_x86_64.dmg';
    assert.deepEqual(readFileSync(join(artifacts,publishedName)),bytes);
    assert.equal(existsSync(join(artifacts,nativeName)),false);
    const checksum = createHash('sha256').update(bytes).digest('hex')+'  '+publishedName+'\n';
    assert.equal(readFileSync(join(artifacts,'SHA256SUMS-'+target+'.txt'),'utf8'),checksum);
    assert.equal(installerAssetName(nativeName,target),publishedName);
  } finally { rmSync(fixture,{recursive:true,force:true}); }
});
