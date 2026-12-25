import { useState } from 'react';

export function Copy({ text }: { text: string }) {
  const [state, setState] = useState('Copy');
  const copy = () =>
    navigator.clipboard.writeText(text).then(
      () => setState('Copied'),
      () => setState('Select and copy'),
    );
  return (
    <button onClick={copy} onBlur={() => setState('Copy')} aria-live="polite">
      {state}
    </button>
  );
}
