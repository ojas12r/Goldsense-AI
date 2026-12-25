/** Turns the simulated pieces into piles of grains. No three.js here, so it can be tested alone. */
export const KIND = {
  solid: 0,
  twenty: 1,
  eighteen: 2,
  hollow: 3,
  silver: 4,
  brass: 5,
  tungsten: 6,
} as const;
export const VERDICT = { match: 0, unsure: 1, mismatch: 2 } as const;

export const GRAIN = 0.094;
const MIDDLE = 14; // g/cm3 at the centre of the scene
const SCALE = 1.9; // scene units for each g/cm3
const LANES = 72; // grains from front to back
export const across = (density: number) => (density - MIDDLE) * SCALE;

export type Piles = { count: number; end: Float32Array; kind: Uint8Array; verdict: Uint8Array };

/** `keep` thins the grains for small devices: 1 keeps all of them, 2 every second one. */
export function pile(file: ArrayBuffer, keep = 1, random = Math.random): Piles {
  const view = new DataView(file);
  const total = Math.floor(file.byteLength / 3);
  const count = Math.floor(total / keep);
  const end = new Float32Array(count * 3);
  const kind = new Uint8Array(count);
  const verdict = new Uint8Array(count);
  const heights = new Map<number, Float32Array>();

  // Pour in a mixed order, so no kind lies under another.
  const order = Uint32Array.from({ length: count }, (_, i) => i * keep);
  for (let i = count - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  order.forEach((piece, i) => {
    const density = view.getUint16(piece * 3, true) / 1000;
    const what = view.getUint8(piece * 3 + 2);
    kind[i] = what >> 2;
    verdict[i] = what & 3;
    const x = across(Math.min(20.5, Math.max(7.5, density)));
    const column = Math.round(x / GRAIN);
    let lanes = heights.get(column);
    if (!lanes) heights.set(column, (lanes = new Float32Array(LANES)));
    let lane = Math.round((LANES - 1) * (0.5 + (random() + random() - 1) * 0.16));
    // A grain rolls forwards or backwards until it lies still. It never rolls to another density.
    for (;;) {
      const next = [lane - 1, lane + 1].filter((l) => l >= 0 && l < LANES);
      const low = next.reduce((a, b) => (lanes![b] < lanes![a] ? b : a));
      if (lanes[lane] - lanes[low] < 1) break;
      lane = low;
    }
    end[i * 3] = column * GRAIN + (random() - 0.5) * GRAIN * 0.6;
    end[i * 3 + 1] = (lanes[lane]++ + 0.5) * GRAIN * 0.8;
    end[i * 3 + 2] = (lane - (LANES - 1) / 2) * GRAIN + (random() - 0.5) * GRAIN * 0.5;
  });
  return { count, end, kind, verdict };
}
