/** Joins the page to the scene: scroll in, words, labels and the scale reading out. */
import Lenis from 'lenis';
import data from '../data/results.json';
import { chapterTime, clamp, step } from '../world/timeline.ts';

const { real, brass, hollow, tungsten } = data.examples;
const size = (e: { reading: { volume: number } | null }) =>
  e.reading!.volume / real.reading!.volume;

export async function dive(root: HTMLElement, onReady: () => void): Promise<() => void> {
  const page = document.documentElement;
  const scale = root.querySelector<HTMLElement>('[data-scale]')!;
  const load = root.querySelector<HTMLElement>('[data-load]')!;
  const chapters = [...root.querySelectorAll<HTMLElement>('[data-chapter]')];
  const beats = [...root.querySelectorAll<HTMLElement>('[data-from]')].map((el) => ({
    el,
    from: Number(el.dataset.from),
    to: Number(el.dataset.to),
    shown: false,
    tags: [...el.querySelectorAll<HTMLElement>('[data-at]')],
  }));

  const [{ World }, pieces] = await Promise.all([
    import('../world/World.ts'),
    fetch('./pieces.json')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('pieces'))))
      .then(
        (p: { bytes: string }) => Uint8Array.from(atob(p.bytes), (c) => c.charCodeAt(0)).buffer,
      ),
    document.fonts.load('600 100px "Mona Sans Variable"', 'GoldSense'),
  ]);

  let shown = '';
  const read = (grams: number) => {
    const text = grams.toFixed(2);
    if (text !== shown) scale.textContent = shown = text;
  };

  const world = new World(
    {
      canvas: root.querySelector('canvas')!,
      bulk: { real: 1, brass: size(brass), hollow: size(hollow), tungsten: size(tungsten) },
      pieces,
      *anchors() {
        for (const b of beats) if (b.shown) yield* b.tags;
      },
      onLoad: (part) => (load.textContent = (real.dry_g * part).toFixed(2)),
      onFrame({ time, under, lite }) {
        page.classList.toggle('lite', lite);
        for (const b of beats) {
          const k = clamp((time - b.from) / (b.to - b.from));
          const now = time > b.from && time < b.to;
          if (now !== b.shown) {
            b.shown = now;
            b.el.classList.toggle('on', now);
          }
          if (!now) continue;
          b.el.style.setProperty('--in', b.from < 0 ? '1' : step(0, 0.34, k).toFixed(3));
          b.el.style.setProperty('--out', b.to > 5 ? '0' : step(0.84, 1, k).toFixed(3));
        }
        page.classList.toggle('under', time > 1.42);
        page.classList.toggle('named', time > 0.7);
        page.classList.toggle('weighed', time > 3.98);
        page.classList.toggle('landed', time > 5.06);
        const stop = Math.min(3, Math.floor((time - 3) * 4 + 0.2));
        if (time < 3) read(real.dry_g - (real.dry_g - real.wet_g) * under);
        else read([real, brass, hollow, tungsten][Math.max(0, stop)].wet_g);
      },
    },
    false,
  );
  await world.ready();
  page.classList.add('live');

  const lenis = new Lenis({ lerp: 0.11, anchors: true });
  let tops: number[] = [];
  const measure = () => {
    tops = chapters.map((c) => c.offsetTop);
    tops.push(Math.max(tops[tops.length - 1] + 1, page.scrollHeight - innerHeight));
    world.seek(chapterTime(tops, scrollY));
  };
  const scroll = () => world.seek(chapterTime(tops, scrollY));
  let frame = requestAnimationFrame(function run(now) {
    lenis.raf(now);
    frame = requestAnimationFrame(run);
  });
  const watch = new ResizeObserver(measure);
  watch.observe(document.body);
  addEventListener('scroll', scroll, { passive: true });
  measure();
  onReady();

  return () => {
    cancelAnimationFrame(frame);
    watch.disconnect();
    removeEventListener('scroll', scroll);
    lenis.destroy();
    world.dispose();
    page.classList.remove('live', 'under', 'named', 'weighed', 'landed');
  };
}
