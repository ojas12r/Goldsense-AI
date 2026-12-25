import {
  alloyDensity,
  HEAVIEST_FILLER,
  KARATS,
  LIGHTEST_FILLER,
  type Karat,
  type Reading,
} from '../lib/gold.ts';

const FROM = 8;
const TO = 20;
const at = (density: number) =>
  Math.min(100, Math.max(0, ((density - FROM) / (TO - FROM)) * 100)) + '%';

const BANDS = ([14, 18, 20, 22, 24] as Karat[]).map((k) => ({
  karat: k,
  low: alloyDensity(KARATS[k], LIGHTEST_FILLER),
  high: alloyDensity(KARATS[k], HEAVIEST_FILLER),
}));
const METALS = [
  ['Brass', 8.5],
  ['Silver', 10.5],
  ['Lead', 11.3],
  ['Tungsten', 19.25],
] as const;

/** Density from 8 to 20 g/cm³, where each karat sits, and where this piece landed. */
export function Ruler({ reading, karat }: { reading: Reading | null; karat: Karat }) {
  // The reading takes the place of a metal's name when it lands on or beside it.
  const beside = METALS.find(([, d]) => reading && Math.abs(d - reading.density) < 0.9);
  const same = beside && reading!.density_low <= beside[1] && beside[1] <= reading!.density_high;
  return (
    <div
      className="ruler"
      role="img"
      aria-label={
        reading
          ? `Density ${reading.density.toFixed(1)} grams per cubic centimetre, on a line from brass at 8.5 to tungsten at 19.25`
          : 'Density line from brass at 8.5 to tungsten at 19.25 grams per cubic centimetre'
      }
    >
      <div className="ruler-line">
        {BANDS.map((b) => (
          <span
            key={b.karat}
            className={`band${b.karat === karat ? ' claimed' : b.karat === 20 ? ' spare' : ''}`}
            style={{ left: at(b.low), right: `calc(100% - ${at(b.high)})` }}
          >
            <b>{b.karat}K</b>
          </span>
        ))}
        {METALS.map(([name, density]) => (
          <span
            key={name}
            className={`metal${name === 'Lead' || (reading && Math.abs(density - reading.density) < 3) ? ' spare' : ''}`}
            style={{ left: at(density) }}
          >
            {name !== beside?.[0] && <i>{name}</i>}
          </span>
        ))}
        {reading && (
          <span
            className={reading.density < 9.5 ? 'mark start' : 'mark'}
            style={{ left: at(reading.density) }}
          >
            <b>
              {reading.density.toFixed(1)}
              {same && `, like ${beside[0].toLowerCase()}`}
            </b>
          </span>
        )}
      </div>
    </div>
  );
}
