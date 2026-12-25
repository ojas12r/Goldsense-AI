import { renderToString } from 'react-dom/server';
import { Check } from './pages/Check.tsx';
import { Landing } from './pages/Landing.tsx';

export const pages = () => ({
  'index.html': renderToString(<Landing />),
  'check.html': renderToString(<Check />),
});
