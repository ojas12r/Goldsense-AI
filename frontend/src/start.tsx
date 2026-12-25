import type { ReactNode } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import '@fontsource-variable/mona-sans/wdth.css';
import './styles.css';

/** The built pages already hold their HTML. The development server starts from an empty page. */
export function start(page: ReactNode) {
  const root = document.getElementById('root')!;
  if (root.firstChild) hydrateRoot(root, page);
  else createRoot(root).render(page);
}
