import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { Copy } from '../components/Copy.tsx';
import { Words } from '../components/Words.tsx';
import data from '../data/results.json';
import { alloyDensity, KARATS } from '../lib/gold.ts';
import { grams, percent, range, rupees } from '../lib/words.ts';

const CODE = 'https://github.com/ojas12r/Goldsense-AI';
const RBI = 'https://www.rbi.org.in/Scripts/NotificationUser.aspx?Id=12859';
const GIA = 'https://www.gia.edu/gems-gemology/winter-1992-gold-content-mercer';
const DEMO = './check.html';

const { real, brass, hollow, tungsten } = data.examples;
const reading = real.reading!;
const number = (n: number) => n.toLocaleString('en-IN');
const offers = (keep: (kind: string) => boolean) => {
  const rows = data.outcomes.filter((o) => keep(o.kind));
  return {
    all: rows.length * data.per_kind,
    passed: Math.round(rows.reduce((n, o) => n + o.match * data.per_kind, 0)),
  };
};
const every = data.outcomes.length * data.per_kind;
const poor = offers((k) => k !== 'Solid 22K' && k !== 'Tungsten core');
const fake = offers((k) => k === 'Tungsten core');
const ONE = poor.passed === 1 ? 'One' : String(poor.passed);

const BANGLES = [
  {
    name: 'Solid 22K',
    verdict: 'Fits 22K',
    e: real,
    text: `Gold all the way through. A lender could offer up to ${rupees(real.offer!.loan)}.`,
  },
  {
    name: 'Plated brass',
    verdict: 'Not solid 22K',
    e: brass,
    text: 'The same 20 grams, but brass needs twice the room. No offer.',
  },
  {
    name: 'Hollow 22K',
    verdict: 'Not solid 22K',
    e: hollow,
    text: 'The gold is real, and the middle is air. From outside, that weighs like a fake.',
  },
  {
    name: 'Tungsten core',
    verdict: 'Fits 22K',
    e: tungsten,
    text: 'This one is a fake, and it passes. Tungsten is as dense as gold.',
  },
];

const FIXED = [
  ['Nothing uploaded', 'Offered up to ₹82,500', 'Asks for two weights'],
  ['Weight', 'Guessed from a photo', 'Read from a scale'],
  ['Gold price', '₹5,500 a gram, fixed in the code', 'Entered for every check'],
  ['A beep as the tap test', 'Scored 80% genuine', 'Noted, never counted'],
  ['Training data', '5,000 invented rows', 'None. It uses the densities of metals'],
];

const CAPS = [
  ['85%', 'on loans up to ₹2.5 lakh'],
  ['80%', 'up to ₹5 lakh'],
  ['75%', 'above that'],
];

const metal = (name: string, density: number, height: number) => (
  <span className="axis" data-at={`g ${density.toFixed(2)} ${height}`}>
    {name}
  </span>
);
const karat = (k: 18 | 20 | 22) => alloyDensity(KARATS[k], 9.55);

/** Words that belong to a stretch of the dive. Times are in chapters, as in World.ts. */
function Beat({
  from,
  to,
  className = '',
  children,
}: {
  from: number;
  to: number;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={`beat ${className}`} data-from={from} data-to={to}>
      {children}
    </div>
  );
}

function Chapter({ tall, still, children }: { tall: number; still?: string; children: ReactNode }) {
  return (
    <section data-chapter className="chapter" style={{ '--tall': tall } as CSSProperties}>
      <div className="stage">
        {still && (
          <img src={`./stills/${still}.webp`} alt="" loading="lazy" width="2560" height="1600" />
        )}
        {children}
      </div>
    </section>
  );
}

export function Landing() {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const page = document.documentElement;
    // The page starts as words and stills. It becomes the dive only where that will work.
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || page.classList.contains('flat'))
      return;
    let stop = () => {};
    let gone = false;
    page.classList.add('loading');
    import('../lib/dive.ts')
      .then(({ dive }) => dive(root.current!, () => page.classList.remove('loading')))
      .then((end) => (gone ? end() : (stop = end)))
      .catch((error) => {
        console.warn('Showing the still version:', error);
        page.classList.remove('loading', 'live');
      });
    return () => {
      gone = true;
      stop();
    };
  }, []);

  return (
    <div ref={root} className="dive">
      <canvas className="world" aria-hidden="true" />
      <div className="veil" aria-hidden="true">
        <span data-load>0.00</span> g
      </div>

      <header className="bar">
        <a href="#top" className="brand">
          GoldSense
        </a>
        <nav aria-label="Site">
          <a href="#results">Results</a>
          <a href={CODE}>GitHub</a>
          <a href={DEMO} className="go">
            Check a piece
          </a>
        </nav>
      </header>

      <div className="reading" aria-hidden="true">
        <span>On the scale</span>
        <b>
          <span data-scale>{real.dry_g.toFixed(2)}</span> g
        </b>
      </div>

      <main id="top">
        <Chapter tall={170} still="surface">
          <h1 className="name">GoldSense</h1>
          <Beat from={-1} to={0.62} className="open">
            <p>A photo can’t tell real gold from plated gold. Two weights can.</p>
          </Beat>
          <Beat from={-1} to={0.3} className="cue">
            <p>Scroll to lower it into the water</p>
          </Beat>
        </Chapter>

        <Chapter tall={300}>
          <Beat from={0.82} to={1.36} className="left air">
            <Words as="h2" text="In air, it weighs 20 grams." />
          </Beat>
          <Beat from={1.55} to={2.08} className="left">
            <Words as="h2" text={`In water, it weighs ${real.wet_g}.`} />
          </Beat>
        </Chapter>

        <Chapter tall={300} still="sum">
          <Beat from={2.12} to={2.97} className="left low">
            <Words
              as="h2"
              text={`The missing ${(real.dry_g - real.wet_g).toFixed(2)} grams gives away its size.`}
            />
            <p className="late">
              Weight and size give the density. Few metals are as dense as gold, so most fakes have
              to be bigger.
            </p>
          </Beat>
          <Beat from={2.2} to={2.97} className="pins">
            <ul className="tags">
              <li data-at="-0.5 0.56 0">
                <b>{reading.volume.toFixed(2)} cm³</b> of metal
              </li>
              <li data-at="-0.62 0.08 0">
                <b>{reading.density.toFixed(1)} g/cm³</b>
              </li>
              <li data-at="-0.5 -0.4 0">
                <b>{range(reading.gold_low, reading.gold_high)}</b> gold
              </li>
            </ul>
          </Beat>
        </Chapter>

        <Chapter tall={640} still="peel">
          {BANGLES.map((b, i) => (
            <Beat
              key={b.name}
              from={3 + i / 4 + 0.008}
              to={3 + i / 4 + (i === 3 ? 0.225 : 0.185)}
              className="left low"
            >
              <p className="kind">{b.name}</p>
              <Words as="h2" text={b.verdict} />
              <p className="late">{b.text}</p>
              <dl className="late">
                <div>
                  <dt>In water</dt>
                  <dd>{grams(b.e.wet_g)}</dd>
                </div>
                <div>
                  <dt>Density</dt>
                  <dd>{b.e.reading!.density.toFixed(1)}</dd>
                </div>
              </dl>
            </Beat>
          ))}
        </Chapter>

        <Chapter tall={560} still="grains">
          <span id="results" className="spot" />
          <Beat from={4.05} to={4.29} className="mid">
            <Words as="h2" text={`${number(every)} simulated pieces. Each grain is one of them.`} />
          </Beat>
          <Beat from={4.34} to={4.6} className="high">
            <Words as="h2" text={`${number(poor.all)} had too little gold. ${ONE} got an offer.`} />
          </Beat>
          <Beat from={4.34} to={4.6} className="pins">
            <div className="axes" aria-hidden="true">
              {metal('Brass', 8.5, -0.55)}
              {metal('Silver', 10.49, -0.55)}
              {metal('18K', karat(18), -0.55)}
              {metal('20K', karat(20), -0.55)}
              {metal('22K', karat(22), -0.55)}
            </div>
          </Beat>
          <Beat from={4.67} to={5.05} className="fake">
            <Words
              as="h2"
              text={`${number(fake.all)} had a tungsten core. ${number(fake.passed)} got an offer.`}
            />
            <p className="late">
              So GoldSense never has the last word. An assayer does. No real gold has been weighed
              yet, and GIA ranked this method <a href={GIA}>least suitable of four</a>.
            </p>
          </Beat>
        </Chapter>

        <div data-chapter className="floor">
          <section>
            <h2>The first version guessed</h2>
            <table>
              <thead>
                <tr>
                  <th scope="col">What it looked at</th>
                  <th scope="col">Then</th>
                  <th scope="col">Now</th>
                </tr>
              </thead>
              <tbody>
                {FIXED.map(([what, then, now]) => (
                  <tr key={what}>
                    <th scope="row">{what}</th>
                    <td data-label="Then">{then}</td>
                    <td data-label="Now">{now}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <section>
            <h2>The loan stops where RBI says</h2>
            <ol className="caps">
              {CAPS.map(([cap, on]) => (
                <li key={cap}>
                  <b>{cap}</b>
                  <span>{on}</span>
                </li>
              ))}
            </ol>
            <p>
              Each cap is a share of the gold’s value. GoldSense counts only the gold it is sure of:
              for a 20 g bangle, that averages {percent(data.lent.mean)} of what is there.{' '}
              <a href={RBI}>Read the RBI rules</a>
            </p>
          </section>

          <section className="run">
            <div>
              <h2>Run it yourself</h2>
              <p>One command starts the Python checker and this site.</p>
            </div>
            <div className="command">
              <code>python start.py</code>
              <Copy text="python start.py" />
            </div>
          </section>

          <a href={DEMO} className="last">
            Check a piece
          </a>

          <footer>
            <span>Built by Ojas Raghav</span>
            <a href={CODE}>GitHub</a>
            <span>For research, not a loan offer</span>
          </footer>
        </div>
      </main>
    </div>
  );
}
