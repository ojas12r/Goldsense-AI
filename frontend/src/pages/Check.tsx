import { useEffect, useMemo, useState, type ChangeEvent, type ReactNode } from 'react';
import { Ruler } from '../components/Ruler.tsx';
import data from '../data/results.json';
import { check, KARAT_LIST, type Karat } from '../lib/gold.ts';
import { headline, percent, range, rupees } from '../lib/words.ts';

const API = import.meta.env.VITE_API_URL as string | undefined;
const EXAMPLES = [
  ['22K bangle', data.examples.real],
  ['Plated brass', data.examples.brass],
  ['Hollow 22K', data.examples.hollow],
] as const;
const priceDay = new Date(data.price.date).toLocaleDateString('en-GB', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

type Fields = { dry: string; wet: string; step: string; price: string; water: string };
const START: Fields = {
  dry: '20.00',
  wet: data.examples.real.wet_g.toFixed(2),
  step: '0.01',
  price: String(data.price.per_gram_22k),
  water: '25',
};

/** The same limits as the API, in words. */
function problem(f: Fields): string | null {
  const [dry, wet, price, water] = [f.dry, f.wet, f.price, f.water].map((v) =>
    v.trim() ? Number(v) : NaN,
  );
  if (!(dry > 0)) return 'Enter the weight in air.';
  if (dry > 1000) return 'Enter 1,000 g or less. RBI caps ornaments at 1 kg a person.';
  if (!(wet > 0)) return 'Enter the weight in water.';
  if (wet >= dry) return 'The weight in water must be less than the weight in air.';
  if (!(price > 0 && price <= 1_000_000)) return "Enter today's price of one gram of 22K.";
  if (!(water >= 0 && water <= 40)) return 'Enter a water temperature from 0 to 40 °C.';
  return null;
}

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  );
}

/** Photo and sound need the server, so they show only when it answers. */
function Uploads({ onStamp }: { onStamp: (text: string) => void }) {
  const [photos, setPhotos] = useState<boolean | null>(null);
  const [stamp, setStamp] = useState('');
  const [tap, setTap] = useState('');
  useEffect(() => {
    if (API)
      fetch(API + '/health')
        .then((r) => r.json())
        .then((h) => setPhotos(Boolean(h.photos)))
        .catch(() => {});
  }, []);
  if (photos === null) return null;

  const send = async (e: ChangeEvent<HTMLInputElement>, kind: 'stamp' | 'tap') => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const say = kind === 'stamp' ? setStamp : setTap;
    say(kind === 'stamp' ? 'Reading the photo' : 'Listening');
    const body = new FormData();
    body.append(kind === 'stamp' ? 'photo' : 'sound', file);
    try {
      const r = await fetch(`${API}/${kind}`, { method: 'POST', body });
      const answer = await r.json();
      if (!r.ok)
        return say(typeof answer.detail === 'string' ? answer.detail : 'This file did not work.');
      if (kind === 'tap') return say(`Rang at ${answer.pitch_hz} Hz for ${answer.ring_ms} ms`);
      onStamp(answer.text);
      say(`Read “${answer.text}”. Compare it with the piece.`);
    } catch {
      say('The server did not answer. Is it running?');
    }
  };
  return (
    <div className="uploads">
      {photos && (
        <Field
          label="Photo of the stamp"
          hint={stamp || 'The photo is sent to OpenRouter to be read.'}
        >
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => send(e, 'stamp')}
          />
        </Field>
      )}
      <Field label="Recording of a tap" hint={tap || 'Noted only. It never changes the answer.'}>
        <input type="file" accept="audio/*" onChange={(e) => send(e, 'tap')} />
      </Field>
    </div>
  );
}

export function Check() {
  const [f, setF] = useState(START);
  const [karat, setKarat] = useState<Karat>(22);
  const [stamp, setStamp] = useState('');
  const [stones, setStones] = useState(false);
  const set = (key: keyof Fields) => (e: ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setF({ ...f, [key]: e.target.value });

  const wrong = problem(f);
  const result = useMemo(
    () =>
      problem(f)
        ? null
        : check({
            karat,
            dry_g: Number(f.dry),
            wet_g: Number(f.wet),
            step_g: Number(f.step),
            price_22k: Number(f.price),
            water_c: Number(f.water),
            stones_or_hollow: stones,
            stamp,
          }),
    [f, karat, stones, stamp],
  );
  const dry = Number(f.dry) || 0;

  return (
    <main className="check">
      <section className={`answer ${result?.verdict ?? 'empty'}`} aria-live="polite">
        <img src="./stills/sum.webp" alt="" width="1600" height="1000" />
        <a href="./index.html" className="home">
          GoldSense
        </a>
        <div className="verdict">
          <strong>{result ? headline(result, karat) : 'Not yet'}</strong>
          <p>{result ? result.reason : wrong}</p>
        </div>
        <Ruler reading={result?.reading ?? null} karat={karat} />
        <dl>
          <div>
            <dt>Gold, by weight</dt>
            <dd>
              {result?.reading
                ? range(result.reading.gold_low, result.reading.gold_high)
                : 'Unknown'}
            </dd>
          </div>
          <div>
            <dt>Value of the gold</dt>
            <dd>{result?.offer ? rupees(result.offer.value) : 'Not given'}</dd>
          </div>
          <div>
            <dt>Largest loan</dt>
            <dd>{result?.offer ? rupees(result.offer.loan) : 'No offer'}</dd>
          </div>
        </dl>
        <p className="small">
          {result?.offer &&
            `Valued at ${percent(result.offer.gold)} gold, the low end of the range. A tungsten core would also pass, so an assayer must confirm it. `}
          {result?.stamp.huid &&
            `Look up ${result.stamp.huid} in the BIS Care app. GoldSense can’t check that a code is real.`}
        </p>
      </section>

      <form onSubmit={(e) => e.preventDefault()}>
        <h1>Check a piece</h1>
        <div className="picks" role="group" aria-label="Fill in an example">
          {EXAMPLES.map(([name, e]) => (
            <button
              key={name}
              type="button"
              aria-pressed={Number(f.dry) === e.dry_g && Number(f.wet) === e.wet_g}
              onClick={() => {
                setF({ ...START, price: f.price });
                setF((now) => ({ ...now, wet: e.wet_g.toFixed(2) }));
                setKarat(22);
                setStones(false);
                setStamp('');
              }}
            >
              {name}
            </button>
          ))}
        </div>
        <div className="two">
          <Field label="Weight in air, g">
            <input inputMode="decimal" value={f.dry} onChange={set('dry')} />
          </Field>
          <Field label="Weight in water, g">
            <input inputMode="decimal" value={f.wet} onChange={set('wet')} />
          </Field>
        </div>
        <Field label="Drag to change the weight in water">
          <input
            type="range"
            min={(dry * 0.86).toFixed(2)}
            max={(dry * 0.96).toFixed(2)}
            step={f.step}
            value={Number(f.wet) || 0}
            disabled={!dry}
            onChange={set('wet')}
          />
        </Field>
        <div className="two">
          <Field label="Claimed purity">
            <select value={karat} onChange={(e) => setKarat(Number(e.target.value) as Karat)}>
              {KARAT_LIST.map((k) => (
                <option key={k} value={k}>
                  {k}K
                </option>
              ))}
            </select>
          </Field>
          <Field label="Smallest step on the scale">
            <select value={f.step} onChange={set('step')}>
              <option value="0.001">0.001 g</option>
              <option value="0.01">0.01 g</option>
              <option value="0.1">0.1 g</option>
            </select>
          </Field>
        </div>
        <div className="two">
          <Field label="Price of 1 g of 22K, ₹" hint={`Filled in with the price on ${priceDay}`}>
            <input inputMode="decimal" value={f.price} onChange={set('price')} />
          </Field>
          <Field label="Water temperature, °C">
            <input inputMode="decimal" value={f.water} onChange={set('water')} />
          </Field>
        </div>
        <Field label="Stamp, if there is one" hint="For example 22K916 AB12C3">
          <input value={stamp} maxLength={60} onChange={(e) => setStamp(e.target.value)} />
        </Field>
        <Uploads onStamp={(text) => setStamp(text)} />
        <label className="tick">
          <input type="checkbox" checked={stones} onChange={(e) => setStones(e.target.checked)} />
          It has stones, or it is hollow
        </label>
      </form>
    </main>
  );
}
