// Puts the finished page into the built HTML, so it can be read before, or without, JavaScript.
import { readFile, rm, writeFile } from 'node:fs/promises';
import { pages } from '../.ssr/server.js';

for (const [file, html] of Object.entries(pages())) {
  const path = new URL(`../dist/${file}`, import.meta.url);
  const page = await readFile(path, 'utf8');
  await writeFile(
    path,
    page.replace('<div id="root"></div>', () => `<div id="root">${html}</div>`),
  );
}
await rm(new URL('../.ssr', import.meta.url), { recursive: true });
