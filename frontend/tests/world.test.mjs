import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { LEVELS, startLevel } from '../src/world/levels.ts';
import { GRAIN, KIND, VERDICT, across, pile } from '../src/world/piles.ts';
import { chapterTime, track } from '../src/world/timeline.ts';

const packed = JSON.parse(
  await readFile(new URL('../public/pieces.json', import.meta.url), 'utf8'),
);
const bytes = Buffer.from(packed.bytes, 'base64');
const file = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
const results = JSON.parse(
  await readFile(new URL('../src/data/results.json', import.meta.url), 'utf8'),
);

test('scroll and time agree, and the ends hold', () => {
  const tops = [0, 1000, 4000, 5000];
  assert.equal(chapterTime(tops, -50), 0);
  assert.equal(chapterTime(tops, 500), 0.5);
  assert.equal(chapterTime(tops, 2500), 1.5);
  assert.equal(chapterTime(tops, 9999), 3);
  assert.equal(
    track(-1, [
      [0, 5],
      [1, 9],
    ]),
    5,
  );
  assert.equal(
    track(0.5, [
      [0, 5],
      [1, 9],
    ]),
    7,
  );
  assert.deepEqual(
    track(2, [
      [0, [0, 0]],
      [1, [1, 2]],
    ]),
    [1, 2],
  );
});

test('the grains are the simulated pieces', () => {
  const { count, kind, verdict } = pile(file);
  assert.equal(count, results.outcomes.length * results.per_kind);
  results.outcomes.forEach((row, k) => {
    for (const [name, code] of Object.entries(VERDICT)) {
      const seen = kind.reduce((n, x, i) => n + (x === k && verdict[i] === code), 0);
      assert.equal(seen, Math.round(row[name] * results.per_kind), `${row.kind}: ${name}`);
    }
  });
  assert.equal(results.outcomes[KIND.tungsten].kind, 'Tungsten core');
});

test('every grain lands at its own density and on the floor or a grain', () => {
  const plain = pile(file, 1, () => 0.5); // no shuffle and no scatter, so grains keep their order
  const view = new DataView(file);
  const seen = new Map();
  for (let i = 0; i < plain.count; i++) {
    const [x, y, z] = plain.end.subarray(i * 3, i * 3 + 3);
    assert.ok(y > 0);
    const key = [x.toFixed(3), y.toFixed(3), z.toFixed(3)].join();
    assert.ok(!seen.has(key), 'two grains in one place');
    seen.set(key, i);
  }
  const want = Array.from({ length: plain.count }, (_, i) =>
    across(Math.min(20.5, Math.max(7.5, view.getUint16(i * 3, true) / 1000))),
  ).sort((a, b) => a - b);
  const got = Array.from({ length: plain.count }, (_, i) => plain.end[i * 3]).sort((a, b) => a - b);
  want.forEach((x, i) => assert.ok(Math.abs(x - got[i]) <= GRAIN / 2 + 1e-4));
});

test('the scene is never drawn smaller than the page, and pixels are the last thing to go', () => {
  LEVELS.forEach((l, i) => {
    assert.ok(l.ratio >= 1);
    if (i) assert.ok(l.ratio <= LEVELS[i - 1].ratio && l.samples <= LEVELS[i - 1].samples);
    if (l.ratio < 1.5) assert.equal(l.samples, 0);
  });
  // A laptop at 150% with graphics in its processor gets every pixel of its screen.
  const card = 'ANGLE (AMD, AMD Radeon(TM) Graphics (0x00001506) Direct3D11 vs_5_0 ps_5_0, D3D11)';
  assert.ok(LEVELS[startLevel(card, false)].ratio >= 1.5);
  assert.equal(startLevel('ANGLE (NVIDIA, NVIDIA GeForce RTX 4060 Direct3D11)', false), 0);
});
