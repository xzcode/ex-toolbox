import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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
