import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { check, largestLoan } from '../src/lib/gold.ts';

const read = async (path) => JSON.parse(await readFile(new URL(path, import.meta.url), 'utf8'));

function same(a, b, where) {
  if (typeof b === 'number')
    return assert.ok(Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b)), where);
  if (b === null || typeof b !== 'object') return assert.equal(a, b, where);
  assert.deepEqual(Object.keys(a).sort(), Object.keys(b).sort(), where);
  for (const key of Object.keys(b)) same(a[key], b[key], `${where}.${key}`);
}

test('the browser gives the same answer as the Python checker', async () => {
  const cases = await read('./cases.json');
  assert.equal(cases.length, 400);
  assert.deepEqual([...new Set(cases.map((c) => c.result.verdict))].sort(), [
    'match',
    'mismatch',
    'unsure',
  ]);
  cases.forEach(({ claim, result }, i) => same(check(claim), result, `case ${i}`));
});

test('the loan stays flat between two tiers', () => {
  assert.equal(largestLoan(295_000), 250_000);
  assert.equal(largestLoan(312_000), 250_000);
  assert.ok(largestLoan(320_000) > 250_000);
});

test('numbers written in the page text match the simulation', async () => {
  const { outcomes, by_weight, lent } = await read('../src/data/results.json');
  const at = (step, g) =>
    by_weight.lines.find((l) => l.step === step).share[by_weight.grams.indexOf(g)];
  assert.ok(at(0.01, 10) > 0.95 && at(0.01, 4) < 0.5, 'most pieces above 10 g, few below 4 g');
  assert.ok(at(0.1, 10) < 0.05, 'a kitchen scale cannot judge 10 g');
  assert.equal(Math.round(lent.mean * 100), 96);
  assert.ok(outcomes.find((o) => o.kind === 'Tungsten core').match > 0.9);
});
