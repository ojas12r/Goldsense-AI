/**
 * The checker from backend/gold, so the demo needs no server.
 * tests/gold.test.mjs compares it with 400 answers from the Python version.
 */
export const GOLD = 19.32;
export const TUNGSTEN = 19.25;
export const HEAVIEST_FILLER = 10.49;
export const LIGHTEST_FILLER = 8.4;

export type Karat = 9 | 14 | 18 | 20 | 22 | 23 | 24;
export const KARATS: Record<Karat, number> = {
  9: 0.375,
  14: 0.585,
  18: 0.75,
  20: 0.833,
  22: 0.916,
  23: 0.958,
  24: 0.995,
};
export const KARAT_LIST = Object.keys(KARATS).map(Number) as Karat[];

export type Claim = {
  karat: Karat;
  dry_g: number;
  wet_g: number;
  step_g: number;
  price_22k: number;
  water_c: number;
  stones_or_hollow: boolean;
  stamp: string;
};
export type Reading = {
  volume: number;
  density: number;
  density_low: number;
  density_high: number;
  gold_low: number;
  gold_high: number;
};
export type Verdict = 'match' | 'unsure' | 'mismatch';
export type Result = {
  verdict: Verdict;
  reason: string;
  reading: Reading | null;
  stamp: { karat: number | null; huid: string | null };
  offer: { gold: number; value: number; loan: number } | null;
};

export const waterDensity = (t: number) =>
  0.999975 * (1 - ((t - 3.983035) ** 2 * (t + 301.797)) / (522528.9 * (t + 69.34881)));

export const alloyDensity = (gold: number, filler: number) =>
  1 / (gold / GOLD + (1 - gold) / filler);

const goldShare = (density: number, filler: number) =>
  Math.min(1, Math.max(0, (1 / density - 1 / filler) / (1 / GOLD - 1 / filler)));

export function measure(dry: number, wet: number, step: number, celsius = 25): Reading | null {
  const water = waterDensity(celsius);
  const volume = (dry - wet) / water;
  const error = (Math.SQRT2 * step) / water;
  if (volume <= error) return null;
  const density_low = dry / (volume + error);
  const density_high = dry / (volume - error);
  return {
    volume,
    density: dry / volume,
    density_low,
    density_high,
    gold_low: goldShare(density_low, HEAVIEST_FILLER),
    gold_high: goldShare(density_high, LIGHTEST_FILLER),
  };
}

const PURITY = new Map(KARAT_LIST.map((k) => [String(Math.round(KARATS[k] * 1000)), k]));

export function parseStamp(input: string): Result['stamp'] {
  let text = input.toUpperCase();
  let karat: number | null = null;
  const mark = text.match(/\b(\d{1,2})\s*KS?\s*(\d{3})\b/);
  if (mark) {
    const found = PURITY.get(mark[2]);
    karat = found === Number(mark[1]) ? found : null;
    text = text.replaceAll(mark[0], ' ');
  } else {
    const old = text.match(new RegExp(`\\b(${[...PURITY.keys()].join('|')})\\b`));
    if (old) {
      karat = PURITY.get(old[1])!;
      text = text.replaceAll(old[0], ' ');
    }
  }
  const huid = (text.match(/\b[A-Z0-9]{6}\b/g) ?? []).find((w) => /\d/.test(w)) ?? null;
  return { karat, huid };
}

function judge(c: Claim): [Verdict, string] {
  const claimed = KARATS[c.karat];
  if (c.stones_or_hollow)
    return [
      'unsure',
      'Stones and trapped air change the weight in water. This piece needs an assayer.',
    ];
  const r = measure(c.dry_g, c.wet_g, c.step_g, c.water_c);
  if (!r)
    return ['unsure', 'The two weights are too close for this scale. Weigh again on a finer one.'];
  if (r.gold_high < claimed) return ['mismatch', `Too light for its size to be solid ${c.karat}K.`];
  const typed = c.stamp.trim() !== '';
  const stamped = typed ? parseStamp(c.stamp).karat : null;
  if (stamped && stamped !== c.karat)
    return ['mismatch', `The stamp says ${stamped}K and the customer says ${c.karat}K.`];
  if (typed && stamped === null)
    return ['unsure', 'The stamp is not one that BIS uses. Check it with a magnifier.'];
  if (r.gold_low > claimed) return ['unsure', `Denser than ${c.karat}K should be. Weigh it again.`];
  if (r.density_high >= TUNGSTEN && c.karat >= 23)
    return ['unsure', 'Tungsten weighs almost the same as pure gold. This piece needs an assayer.'];
  const lower = KARAT_LIST.filter((k) => k < c.karat).at(-1);
  if (lower && r.gold_low <= KARATS[lower])
    return ['unsure', `It could be ${c.karat}K or ${lower}K. Use a finer scale.`];
  if (r.gold_low === 0) return ['unsure', 'This scale is too coarse for a piece this small.'];
  return ['match', `The weight fits solid ${c.karat}K.`];
}

const TIERS = [
  [0.85, 250_000],
  [0.8, 500_000],
  [0.75, Infinity],
];
export const largestLoan = (value: number) =>
  Math.floor(Math.max(...TIERS.map(([share, ceiling]) => Math.min(share * value, ceiling))) + 1e-6);

export function check(c: Claim): Result {
  const [verdict, reason] = judge(c);
  const reading = measure(c.dry_g, c.wet_g, c.step_g, c.water_c);
  let offer: Result['offer'] = null;
  if (verdict === 'match' && reading) {
    const gold = Math.min(reading.gold_low, KARATS[c.karat]);
    const value = (c.dry_g * gold * c.price_22k) / KARATS[22];
    offer = { gold, value: Math.trunc(value), loan: largestLoan(value) };
  }
  return { verdict, reason, reading, stamp: parseStamp(c.stamp), offer };
}
