import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const read = path => readFileSync(path, 'utf8');
const dir = 'app/design-system/';
const globals = read('app/globals.css');

test('local families and licenses match the preserved upstream hashes', () => {
  const manifest = read(dir + 'fonts/README.md');
  const faces = read(dir + 'fonts.ts');
  const entries = [...manifest.matchAll(/\[([^\]]+)\]\(.+?\) \| .([a-f0-9]{64}). \|/g)];
  assert.equal(entries.length, 7);
  for (const [, encoded, digest] of entries) {
    const name = decodeURIComponent(encoded);
    const file = readFileSync(dir + 'fonts/' + name);
    const bytes = name.endsWith('.txt') ? file.toString().replaceAll('\r\n', '\n') : file;
    assert.equal(createHash('sha256').update(bytes).digest('hex'), digest, name);
    if (name.endsWith('.ttf')) assert.ok(faces.includes('./fonts/' + name));
  }
});

test('two families per composition and matching display tokens', () => {
  const { living } = JSON.parse(read('data/typography-tokens.json'));
  assert.deepEqual(living.editorial, ['Instrument Serif', 'Inter']);
  assert.deepEqual(living.technical, ['Inter', 'JetBrains Mono']);
  const scope = read('app/typography-vars.css').split(living.scope + ' {')[1].split('}')[0];
  assert.ok(scope.includes('--ur-type-hero-size: ' + living.heroSize + ';'));
  assert.ok(scope.includes('--ur-type-hero-weight: ' + living.heroWeight + ';'));
  for (const key of ['serif', 'sans', 'mono']) {
    assert.ok(scope.includes('var(--ds-' + key + ')'));
    assert.ok(read(dir + 'fonts.ts').includes("variable: '--ds-" + key + "'"));
  }
});

test('gallery samples agree with the shared palette and timing scale', () => {
  const gallery = read(dir + 'Gallery.tsx');
  for (const [token, hex] of [['ruah-50','#fafafa'], ['ruah-950','#1a1a1a'], ['accent-gold','#c5a059']]) {
    assert.ok(globals.includes('--color-' + token + ': ' + hex + ';'));
    assert.ok(gallery.includes("'" + hex.toUpperCase() + "', '" + token + "'"));
  }
  for (const [name, ms] of Object.entries({fast:160, base:240, overlay:320, slow:400, glacial:700})) {
    assert.ok(globals.includes('--motion-' + name + ': ' + ms + 'ms;'));
  }
});
