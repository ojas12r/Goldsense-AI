/**
 * What to give up, step by step, when frames take too long. Pixels go last: a scene drawn smaller
 * than the screen is stretched, and that blurs the name and the carving. Never draw below 1.
 */
export const LEVELS = [
  { ratio: 2, samples: 4, mirror: 1024, bloom: 0.5, fine: true },
  { ratio: 1.5, samples: 4, mirror: 1024, bloom: 0.4, fine: true },
  { ratio: 1.5, samples: 0, mirror: 512, bloom: 0.3, fine: true },
  { ratio: 1.25, samples: 0, mirror: 512, bloom: 0.3, fine: false },
  { ratio: 1, samples: 0, mirror: 384, bloom: 0.3, fine: false },
];

const SMALL =
  /intel|iris|uhd|radeon(\(tm\))? graphics|vega \d|mali|adreno|powervr|swiftshader|llvmpipe/i;

/** Graphics built into a processor start without multisampling, which costs them the most. */
export const startLevel = (card: string, touch: boolean) => (touch || SMALL.test(card) ? 2 : 0);
